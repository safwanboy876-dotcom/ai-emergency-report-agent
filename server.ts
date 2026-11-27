import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import {
  bootstrapAdmin,
  createSessionToken,
  extractBearerToken,
  getAdminConfigState,
  requireAdmin,
  revokeSessionToken,
  verifyAdminLogin,
  verifySessionToken,
  type AdminRequest,
} from './server/auth.ts';
import { db, UPLOADS_DIR } from './server/db.ts';
import { runEmergencyTriage } from './server/gemini.ts';
import type { EmergencyCategory, ReportStatus, ResourceType, UrgencyLevel } from './src/types.ts';

dotenv.config();

const PORT = 3000;
const VALID_CATEGORIES = new Set<EmergencyCategory>([
  'Medical',
  'Fire',
  'Crime & Safety',
  'Road Accident',
  'Natural Disaster',
  'Utility Hazard',
  'Missing Person',
  'Other',
]);
const VALID_URGENCIES = new Set<UrgencyLevel>(['Critical', 'High', 'Moderate', 'Low']);
const VALID_STATUSES = new Set<ReportStatus>(['Pending', 'In Progress', 'Resolved', 'Closed']);
const VALID_RESOURCE_TYPES = new Set<ResourceType>([
  'Hospital',
  'Ambulance',
  'Fire Station',
  'Police Station',
  'Blood Bank',
  'Disaster Relief Center',
]);

const FALLBACK_CITIES: Record<string, { lat: number; lng: number; display: string }> = {
  chennai: { lat: 13.0827, lng: 80.2707, display: 'Chennai, Tamil Nadu, India' },
  madurai: { lat: 9.9252, lng: 78.1198, display: 'Madurai, Tamil Nadu, India' },
  coimbatore: { lat: 11.0168, lng: 76.9558, display: 'Coimbatore, Tamil Nadu, India' },
  trichy: { lat: 10.7905, lng: 78.7047, display: 'Tiruchirappalli, Tamil Nadu, India' },
  salem: { lat: 11.6643, lng: 78.146, display: 'Salem, Tamil Nadu, India' },
  bengaluru: { lat: 12.9716, lng: 77.5946, display: 'Bengaluru, Karnataka, India' },
};

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

function generateReportId(): string {
  const year = new Date().getFullYear();
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `EMG-${year}-${suffix}`;
}

function saveBase64Image(dataUrl: string): string | null {
  const match = dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    throw new Error('Invalid image format. Only JPEG, PNG, and WebP images are supported.');
  }
  const mime = match[1];
  const base64Data = match[2];
  const buffer = Buffer.from(base64Data, 'base64');
  if (buffer.byteLength > 3 * 1024 * 1024) {
    throw new Error('Image exceeds maximum allowed size of 3 MB.');
  }
  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
  const filename = `${crypto.randomUUID()}.${ext}`;
  const resolvedPath = path.resolve(UPLOADS_DIR, filename);
  if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep)) {
    throw new Error('Invalid upload target path.');
  }
  fs.writeFileSync(resolvedPath, buffer);
  return `/api/uploads/${filename}`;
}

function cleanStr(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '6mb' }));

  // Serve validated uploaded images with strict path confinement
  app.get('/api/uploads/:filename', (req: Request, res: Response) => {
    const filename = path.basename(String(req.params.filename || ''));
    if (!/^[a-f0-9-]+\.(jpg|png|webp)$/i.test(filename)) {
      res.status(400).json({ error: 'Invalid filename.' });
      return;
    }
    const targetPath = path.resolve(UPLOADS_DIR, filename);
    if (!targetPath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }
    res.sendFile(targetPath);
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'AI Emergency Report Agent', timestamp: new Date().toISOString() });
  });

  // --- Emergency Reports ---
  app.post('/api/reports', (req: Request, res: Response) => {
    try {
      const body = req.body as Record<string, unknown>;
      const reporterName = cleanStr(body.reporter_name, 120) || null;
      const category = cleanStr(body.category, 60) as EmergencyCategory;
      const urgency = (cleanStr(body.urgency, 30) || 'High') as UrgencyLevel;
      const description = cleanStr(body.description, 2500);
      const locationText = cleanStr(body.location_text, 400);
      const incidentDatetime = cleanStr(body.incident_datetime, 64) || new Date().toISOString();
      const contactInfo = cleanStr(body.contact_info, 160) || null;
      const aiSummary = cleanStr(body.ai_summary, 600) || null;

      const lat = typeof body.latitude === 'number' && Number.isFinite(body.latitude) ? body.latitude : null;
      const lng = typeof body.longitude === 'number' && Number.isFinite(body.longitude) ? body.longitude : null;

      if (!VALID_CATEGORIES.has(category)) {
        res.status(400).json({ error: 'Please select a valid emergency category.' });
        return;
      }
      if (!VALID_URGENCIES.has(urgency)) {
        res.status(400).json({ error: 'Invalid urgency level.' });
        return;
      }
      if (description.length < 10) {
        res.status(400).json({ error: 'Please provide an incident description of at least 10 characters.' });
        return;
      }
      if (locationText.length < 3) {
        res.status(400).json({ error: 'Please provide an incident location or use GPS sharing.' });
        return;
      }

      let imagePath: string | null = null;
      if (typeof body.image_data === 'string' && body.image_data.trim().length > 0) {
        imagePath = saveBase64Image(body.image_data.trim());
      }

      const id = generateReportId();
      const now = new Date().toISOString();

      const insertReport = db.prepare(`
        INSERT INTO reports (id, reporter_name, category, urgency, description, location_text, latitude, longitude, incident_datetime, contact_info, image_path, status, assigned_unit, ai_summary, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', NULL, ?, ?, ?)
      `);
      const insertHistory = db.prepare(`
        INSERT INTO report_history (report_id, status, note, updated_by, created_at)
        VALUES (?, 'Pending', ?, 'System Intake', ?)
      `);
      const insertNotification = db.prepare(`
        INSERT INTO notifications (title, message, level, report_id, is_read, created_at)
        VALUES (?, ?, ?, ?, 0, ?)
      `);

      const tx = db.transaction(() => {
        insertReport.run(
          id,
          reporterName,
          category,
          urgency,
          description,
          locationText,
          lat,
          lng,
          incidentDatetime,
          contactInfo,
          imagePath,
          aiSummary,
          now,
          now
        );
        insertHistory.run(
          id,
          `Emergency report logged (${category} · ${urgency} urgency). Awaiting coordinator verification.`,
          now
        );
        insertNotification.run(
          `New ${urgency} ${category} Report`,
          `Report ${id} submitted at ${locationText}.`,
          urgency === 'Critical' || urgency === 'High' ? 'alert' : 'info',
          id,
          now
        );
      });
      tx();

      const created = db.prepare('SELECT * FROM reports WHERE id = ?').get(id) as Record<string, unknown>;
      const history = db
        .prepare('SELECT * FROM report_history WHERE report_id = ? ORDER BY id ASC')
        .all(id);

      res.status(201).json({ ...created, history });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to save emergency report.';
      res.status(400).json({ error: message });
    }
  });

  app.get('/api/reports/track/:id', (req: Request, res: Response) => {
    const rawId = cleanStr(req.params.id, 40).toUpperCase();
    if (!/^[A-Z0-9-]+$/.test(rawId)) {
      res.status(400).json({ error: 'Invalid Report ID format.' });
      return;
    }

    const report = db.prepare('SELECT * FROM reports WHERE UPPER(id) = ?').get(rawId) as
      | (Record<string, unknown> & { contact_info?: string | null })
      | undefined;

    if (!report) {
      res.status(404).json({ error: `No emergency report found matching ID "${rawId}".` });
      return;
    }

    const token = extractBearerToken(req);
    const isAdmin = token ? verifySessionToken(token).valid : false;

    const history = db
      .prepare('SELECT * FROM report_history WHERE report_id = ? ORDER BY id ASC')
      .all(report.id);

    const safeReport = { ...report, history };
    if (!isAdmin && safeReport.contact_info) {
      safeReport.contact_info = 'Provided (Protected for privacy)';
    }

    res.json(safeReport);
  });

  // --- Emergency Resources (Public Read + Geolocation Distance) ---
  app.get('/api/resources', (req: Request, res: Response) => {
    const typeFilter = cleanStr(req.query.type, 60);
    const q = cleanStr(req.query.q, 120).toLowerCase();
    const verifiedParam = req.query.verified;
    const lat = req.query.lat ? Number(req.query.lat) : NaN;
    const lng = req.query.lng ? Number(req.query.lng) : NaN;
    const hasCoords = Number.isFinite(lat) && Number.isFinite(lng);

    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (typeFilter && typeFilter !== 'All' && VALID_RESOURCE_TYPES.has(typeFilter as ResourceType)) {
      conditions.push('type = ?');
      params.push(typeFilter);
    }
    if (verifiedParam === '1' || verifiedParam === 'true') {
      conditions.push('verified = 1');
    } else if (verifiedParam === '0' || verifiedParam === 'false') {
      conditions.push('verified = 0');
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = db
      .prepare(`SELECT * FROM resources ${whereClause} ORDER BY verified DESC, id ASC`)
      .all(...params) as Array<Record<string, unknown> & { verified: number; latitude: number; longitude: number; name: string; city: string; address: string; type: string }>;

    let mapped = rows.map((row) => ({
      ...row,
      verified: Boolean(row.verified),
      distanceKm: hasCoords ? haversineKm(lat, lng, row.latitude, row.longitude) : undefined,
    }));

    if (q) {
      mapped = mapped.filter(
        (r) =>
          r.name.toLowerCase().includes(q) ||
          r.city.toLowerCase().includes(q) ||
          r.address.toLowerCase().includes(q) ||
          r.type.toLowerCase().includes(q)
      );
    }

    if (hasCoords) {
      mapped.sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));
    }

    res.json({ resources: mapped });
  });

  // --- Geocoding Proxy (OpenStreetMap Nominatim with safe fallback) ---
  app.get('/api/geocode', async (req: Request, res: Response) => {
    const q = cleanStr(req.query.q, 160);
    if (q.length < 2) {
      res.status(400).json({ error: 'Enter at least 2 characters to search a location.' });
      return;
    }

    const key = q.toLowerCase();
    for (const [cityKey, coords] of Object.entries(FALLBACK_CITIES)) {
      if (key === cityKey) {
        res.json({ latitude: coords.lat, longitude: coords.lng, displayName: coords.display });
        return;
      }
    }

    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`;
      const upstream = await fetch(url, {
        headers: {
          'User-Agent': 'AIEmergencyReportAgent/1.0 (civic-emergency-platform)',
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(4500),
      });
      if (!upstream.ok) {
        throw new Error(`Geocoder returned ${upstream.status}`);
      }
      const data = (await upstream.json()) as Array<{ lat: string; lon: string; display_name: string }>;
      if (!Array.isArray(data) || data.length === 0) {
        res.status(404).json({ error: `Could not locate "${q}". Try a city or landmark name.` });
        return;
      }
      res.json({
        latitude: Number(data[0].lat),
        longitude: Number(data[0].lon),
        displayName: data[0].display_name,
      });
    } catch {
      res.status(502).json({ error: 'Location lookup service temporarily unavailable. You can still enter an address directly.' });
    }
  });

  app.get('/api/reverse-geocode', async (req: Request, res: Response) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      res.status(400).json({ error: 'Valid latitude and longitude are required.' });
      return;
    }
    try {
      const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`;
      const upstream = await fetch(url, {
        headers: {
          'User-Agent': 'AIEmergencyReportAgent/1.0 (civic-emergency-platform)',
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(4500),
      });
      if (!upstream.ok) throw new Error('Reverse geocode error');
      const data = (await upstream.json()) as { display_name?: string };
      res.json({
        displayName: data.display_name || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
      });
    } catch {
      res.json({
        displayName: `GPS Coordinates: ${lat.toFixed(5)}, ${lng.toFixed(5)}`,
      });
    }
  });

  // --- AI Emergency Triage Assistant (Gemini API) ---
  app.post('/api/ai/triage', async (req: Request, res: Response) => {
    try {
      const body = req.body as Record<string, unknown>;
      const message = cleanStr(body.message, 2000);
      const preferredLanguage = body.preferredLanguage === 'ta' ? 'ta' : 'en';
      const locationText = cleanStr(body.locationText, 240) || undefined;
      const rawHistory = Array.isArray(body.history) ? body.history : [];

      if (message.length < 3) {
        res.status(400).json({ error: 'Please describe the emergency so the AI assistant can assist you.' });
        return;
      }

      const history = rawHistory
        .filter(
          (item): item is { role: 'user' | 'assistant'; text: string } =>
            Boolean(item) &&
            typeof item === 'object' &&
            ((item as { role?: unknown }).role === 'user' || (item as { role?: unknown }).role === 'assistant') &&
            typeof (item as { text?: unknown }).text === 'string'
        )
        .map((item) => ({ role: item.role, text: item.text.slice(0, 1200) }));

      const result = await runEmergencyTriage({
        message,
        preferredLanguage,
        history,
        locationText,
      });

      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI assistant error.';
      if (msg.includes('GEMINI_API_KEY')) {
        res.status(503).json({
          error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to enable the AI Emergency Agent.',
        });
        return;
      }
      res.status(500).json({ error: `AI triage failed: ${msg}` });
    }
  });

  // --- Notifications ---
  app.get('/api/notifications', (_req: Request, res: Response) => {
    const rows = db
      .prepare('SELECT * FROM notifications ORDER BY id DESC LIMIT 30')
      .all() as Array<Record<string, unknown> & { is_read: number }>;
    res.json({
      notifications: rows.map((n) => ({ ...n, is_read: Boolean(n.is_read) })),
    });
  });

  app.patch('/api/notifications/:id/read', (req: Request, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'Invalid notification ID.' });
      return;
    }
    db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ?').run(id);
    res.json({ ok: true });
  });

  app.post('/api/notifications/read-all', (_req: Request, res: Response) => {
    db.prepare('UPDATE notifications SET is_read = 1').run();
    res.json({ ok: true });
  });

  // --- Admin Auth ---
  app.get('/api/admin/status', (req: Request, res: Response) => {
    const cfg = getAdminConfigState();
    const token = extractBearerToken(req);
    const session = token ? verifySessionToken(token) : { valid: false };
    res.json({
      configured: cfg.configured,
      hasEnvOverride: cfg.hasEnvOverride,
      configuredEmail: cfg.email,
      authenticated: session.valid,
      email: session.email ?? null,
    });
  });

  app.post('/api/admin/bootstrap', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const email = cleanStr(body.email, 120);
    const password = typeof body.password === 'string' ? body.password : '';
    const result = bootstrapAdmin(email, password);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    const token = createSessionToken(email.toLowerCase());
    res.status(201).json({ token, email: email.toLowerCase() });
  });

  app.post('/api/admin/login', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const email = cleanStr(body.email, 120) || undefined;
    const password = typeof body.password === 'string' ? body.password : '';
    if (!password) {
      res.status(400).json({ error: 'Administrator passcode is required.' });
      return;
    }
    const result = verifyAdminLogin(password, email);
    if (!result.ok || !result.adminEmail) {
      res.status(401).json({ error: result.error || 'Authentication failed.' });
      return;
    }
    const token = createSessionToken(result.adminEmail);
    res.json({ token, email: result.adminEmail });
  });

  app.post('/api/admin/logout', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (token) revokeSessionToken(token);
    res.json({ ok: true });
  });

  // --- Protected Admin Endpoints ---
  app.get('/api/admin/stats', requireAdmin, (_req: AdminRequest, res: Response) => {
    const total = (db.prepare('SELECT COUNT(*) as c FROM reports').get() as { c: number }).c;
    const pending = (db.prepare("SELECT COUNT(*) as c FROM reports WHERE status = 'Pending'").get() as { c: number }).c;
    const inProgress = (db.prepare("SELECT COUNT(*) as c FROM reports WHERE status = 'In Progress'").get() as { c: number }).c;
    const resolved = (db.prepare("SELECT COUNT(*) as c FROM reports WHERE status = 'Resolved'").get() as { c: number }).c;
    const closed = (db.prepare("SELECT COUNT(*) as c FROM reports WHERE status = 'Closed'").get() as { c: number }).c;

    const byCategory = db
      .prepare('SELECT category, COUNT(*) as count FROM reports GROUP BY category ORDER BY count DESC')
      .all() as Array<{ category: string; count: number }>;

    const byUrgency = db
      .prepare('SELECT urgency, COUNT(*) as count FROM reports GROUP BY urgency ORDER BY count DESC')
      .all() as Array<{ urgency: string; count: number }>;

    res.json({ total, pending, inProgress, resolved, closed, byCategory, byUrgency });
  });

  app.get('/api/admin/reports', requireAdmin, (req: AdminRequest, res: Response) => {
    const statusFilter = cleanStr(req.query.status, 30);
    const categoryFilter = cleanStr(req.query.category, 60);

    const conditions: string[] = [];
    const params: string[] = [];
    if (statusFilter && statusFilter !== 'All' && VALID_STATUSES.has(statusFilter as ReportStatus)) {
      conditions.push('status = ?');
      params.push(statusFilter);
    }
    if (categoryFilter && categoryFilter !== 'All' && VALID_CATEGORIES.has(categoryFilter as EmergencyCategory)) {
      conditions.push('category = ?');
      params.push(categoryFilter);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const reports = db
      .prepare(`SELECT * FROM reports ${where} ORDER BY created_at DESC LIMIT 100`)
      .all(...params) as Array<Record<string, unknown> & { id: string }>;

    const enriched = reports.map((r) => ({
      ...r,
      history: db.prepare('SELECT * FROM report_history WHERE report_id = ? ORDER BY id ASC').all(r.id),
    }));

    res.json({ reports: enriched });
  });

  app.patch('/api/admin/reports/:id', requireAdmin, (req: AdminRequest, res: Response) => {
    const rawId = cleanStr(req.params.id, 40).toUpperCase();
    const existing = db.prepare('SELECT * FROM reports WHERE UPPER(id) = ?').get(rawId) as
      | (Record<string, unknown> & { id: string; status: ReportStatus; urgency: UrgencyLevel; assigned_unit: string | null })
      | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const nextStatus = (cleanStr(body.status, 30) || existing.status) as ReportStatus;
    const nextUrgency = (cleanStr(body.urgency, 30) || existing.urgency) as UrgencyLevel;
    const assignedUnit = body.assigned_unit !== undefined ? cleanStr(body.assigned_unit, 160) || null : existing.assigned_unit;
    const note = cleanStr(body.note, 500) || `Status updated to ${nextStatus}.`;

    if (!VALID_STATUSES.has(nextStatus)) {
      res.status(400).json({ error: 'Invalid status value.' });
      return;
    }
    if (!VALID_URGENCIES.has(nextUrgency)) {
      res.status(400).json({ error: 'Invalid urgency level.' });
      return;
    }

    const now = new Date().toISOString();
    const actor = req.adminEmail || 'Administrator';

    const tx = db.transaction(() => {
      db.prepare('UPDATE reports SET status = ?, urgency = ?, assigned_unit = ?, updated_at = ? WHERE id = ?').run(
        nextStatus,
        nextUrgency,
        assignedUnit,
        now,
        existing.id
      );
      db.prepare('INSERT INTO report_history (report_id, status, note, updated_by, created_at) VALUES (?, ?, ?, ?, ?)').run(
        existing.id,
        nextStatus,
        note,
        actor,
        now
      );
      db.prepare('INSERT INTO notifications (title, message, level, report_id, is_read, created_at) VALUES (?, ?, ?, ?, 0, ?)').run(
        `Report ${existing.id}: ${nextStatus}`,
        note,
        nextStatus === 'Resolved' ? 'success' : 'info',
        existing.id,
        now
      );
    });
    tx();

    const updated = db.prepare('SELECT * FROM reports WHERE id = ?').get(existing.id);
    const history = db.prepare('SELECT * FROM report_history WHERE report_id = ? ORDER BY id ASC').all(existing.id);
    res.json({ ...(updated as Record<string, unknown>), history });
  });

  app.post('/api/admin/resources', requireAdmin, (req: AdminRequest, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const name = cleanStr(body.name, 160);
    const type = cleanStr(body.type, 60) as ResourceType;
    const address = cleanStr(body.address, 260);
    const city = cleanStr(body.city, 100);
    const phone = cleanStr(body.phone, 60);
    const emergencyPhone = cleanStr(body.emergency_phone, 40) || null;
    const latitude = Number(body.latitude);
    const longitude = Number(body.longitude);
    const verified = body.verified === false ? 0 : 1;
    const operatingHours = cleanStr(body.operating_hours, 80) || '24/7';
    const notes = cleanStr(body.notes, 300) || null;

    if (!name || !VALID_RESOURCE_TYPES.has(type) || !address || !city || !phone) {
      res.status(400).json({ error: 'Name, valid type, address, city, and phone are required.' });
      return;
    }
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      res.status(400).json({ error: 'Valid latitude and longitude coordinates are required.' });
      return;
    }

    const now = new Date().toISOString();
    const result = db
      .prepare(
        `INSERT INTO resources (name, type, address, city, phone, emergency_phone, latitude, longitude, verified, operating_hours, notes, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(name, type, address, city, phone, emergencyPhone, latitude, longitude, verified, operatingHours, notes, now);

    const created = db.prepare('SELECT * FROM resources WHERE id = ?').get(result.lastInsertRowid) as Record<string, unknown> & {
      verified: number;
    };
    res.status(201).json({ ...created, verified: Boolean(created.verified) });
  });

  app.patch('/api/admin/resources/:id', requireAdmin, (req: AdminRequest, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'Invalid resource ID.' });
      return;
    }
    const existing = db.prepare('SELECT * FROM resources WHERE id = ?').get(id) as
      | (Record<string, unknown> & { verified: number; name: string; phone: string; operating_hours: string; notes: string | null })
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Resource not found.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const verified = typeof body.verified === 'boolean' ? (body.verified ? 1 : 0) : existing.verified;
    const name = body.name !== undefined ? cleanStr(body.name, 160) || existing.name : existing.name;
    const phone = body.phone !== undefined ? cleanStr(body.phone, 60) || existing.phone : existing.phone;
    const operatingHours =
      body.operating_hours !== undefined ? cleanStr(body.operating_hours, 80) || existing.operating_hours : existing.operating_hours;
    const notes = body.notes !== undefined ? cleanStr(body.notes, 300) || null : existing.notes;

    db.prepare('UPDATE resources SET verified = ?, name = ?, phone = ?, operating_hours = ?, notes = ? WHERE id = ?').run(
      verified,
      name,
      phone,
      operatingHours,
      notes,
      id
    );
    const updated = db.prepare('SELECT * FROM resources WHERE id = ?').get(id) as Record<string, unknown> & { verified: number };
    res.json({ ...updated, verified: Boolean(updated.verified) });
  });

  app.delete('/api/admin/resources/:id', requireAdmin, (req: AdminRequest, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'Invalid resource ID.' });
      return;
    }
    const info = db.prepare('DELETE FROM resources WHERE id = ?').run(id);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Resource not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // Vite middleware (dev) or static dist serving (prod)
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AI Emergency Report Agent server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

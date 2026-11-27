import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const DB_PATH = path.resolve(DATA_DIR, 'emergency.db');
export const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS reports (
    id TEXT PRIMARY KEY,
    reporter_name TEXT,
    category TEXT NOT NULL,
    urgency TEXT NOT NULL,
    description TEXT NOT NULL,
    location_text TEXT NOT NULL,
    latitude REAL,
    longitude REAL,
    incident_datetime TEXT NOT NULL,
    contact_info TEXT,
    image_path TEXT,
    status TEXT NOT NULL DEFAULT 'Pending',
    assigned_unit TEXT,
    ai_summary TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS report_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    report_id TEXT NOT NULL,
    status TEXT NOT NULL,
    note TEXT NOT NULL,
    updated_by TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (report_id) REFERENCES reports(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS resources (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    type TEXT NOT NULL,
    address TEXT NOT NULL,
    city TEXT NOT NULL,
    phone TEXT NOT NULL,
    emergency_phone TEXT,
    latitude REAL NOT NULL,
    longitude REAL NOT NULL,
    verified INTEGER NOT NULL DEFAULT 1,
    operating_hours TEXT NOT NULL DEFAULT '24/7',
    notes TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    level TEXT NOT NULL DEFAULT 'info',
    report_id TEXT,
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admin_credentials (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    email TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status);
  CREATE INDEX IF NOT EXISTS idx_reports_category ON reports(category);
  CREATE INDEX IF NOT EXISTS idx_history_report_id ON report_history(report_id);
  CREATE INDEX IF NOT EXISTS idx_resources_type ON resources(type);
  CREATE INDEX IF NOT EXISTS idx_resources_verified ON resources(verified);
`);

function seedInitialData(): void {
  const resourceCountRow = db.prepare('SELECT COUNT(*) as count FROM resources').get() as { count: number };
  if (resourceCountRow.count === 0) {
    const now = new Date().toISOString();
    const insertResource = db.prepare(`
      INSERT INTO resources (name, type, address, city, phone, emergency_phone, latitude, longitude, verified, operating_hours, notes, created_at)
      VALUES (@name, @type, @address, @city, @phone, @emergency_phone, @latitude, @longitude, @verified, @operating_hours, @notes, @created_at)
    `);

    const seedResources = [
      {
        name: 'Rajiv Gandhi Government General Hospital',
        type: 'Hospital',
        address: 'EVR Periyar Salai, Park Town',
        city: 'Chennai',
        phone: '+91-44-2530-5000',
        emergency_phone: '108',
        latitude: 13.0818,
        longitude: 80.2775,
        verified: 1,
        operating_hours: '24/7 Trauma & Emergency',
        notes: 'Level-1 trauma center, burn ward, and emergency ICU.',
        created_at: now,
      },
      {
        name: 'Apollo Emergency & Trauma Center (Greams Road)',
        type: 'Hospital',
        address: '21 Greams Lane, Off Greams Road',
        city: 'Chennai',
        phone: '+91-44-2829-3333',
        emergency_phone: '1066',
        latitude: 13.0631,
        longitude: 80.2516,
        verified: 1,
        operating_hours: '24/7 Cardiac & Trauma',
        notes: 'Cardiac emergency unit and poison control support.',
        created_at: now,
      },
      {
        name: '108 Emergency Ambulance Dispatch Hub — Central',
        type: 'Ambulance',
        address: 'DMS Campus, Teynampet',
        city: 'Chennai',
        phone: '108',
        emergency_phone: '108',
        latitude: 13.0453,
        longitude: 80.2496,
        verified: 1,
        operating_hours: '24/7 Dispatch',
        notes: 'State emergency medical ambulance fleet.',
        created_at: now,
      },
      {
        name: 'TN Fire & Rescue Services — Egmore Station',
        type: 'Fire Station',
        address: '17 Rukmani Lakshmipathi Road, Egmore',
        city: 'Chennai',
        phone: '+91-44-2855-4321',
        emergency_phone: '101',
        latitude: 13.0734,
        longitude: 80.2591,
        verified: 1,
        operating_hours: '24/7 Fire & Hazmat',
        notes: 'Fire engines, hydraulic rescue ladders, and water rescue.',
        created_at: now,
      },
      {
        name: 'Greater Chennai Police Control Room',
        type: 'Police Station',
        address: '132 EVK Sampath Salai, Vepery',
        city: 'Chennai',
        phone: '+91-44-2345-2320',
        emergency_phone: '100',
        latitude: 13.0836,
        longitude: 80.2647,
        verified: 1,
        operating_hours: '24/7 Control Room',
        notes: 'Rapid response patrol coordination and cyber/crime desk.',
        created_at: now,
      },
      {
        name: 'Tamil Nadu State Blood Transfusion Council Bank',
        type: 'Blood Bank',
        address: '417 Pantheon Road, Egmore',
        city: 'Chennai',
        phone: '+91-44-2819-0468',
        emergency_phone: '104',
        latitude: 13.0719,
        longitude: 80.2554,
        verified: 1,
        operating_hours: '24/7 Blood & Platelets',
        notes: 'Cross-matched whole blood, PRBC, and platelet units.',
        created_at: now,
      },
      {
        name: 'State Disaster Relief & Shelter Center — Chepauk',
        type: 'Disaster Relief Center',
        address: 'Ezhilagam Campus, Kamarajar Salai, Chepauk',
        city: 'Chennai',
        phone: '+91-44-2859-3990',
        emergency_phone: '1070',
        latitude: 13.0637,
        longitude: 80.2817,
        verified: 1,
        operating_hours: '24/7 Emergency Operations',
        notes: 'Flood evacuation staging, emergency rations, and shelter coordination.',
        created_at: now,
      },
      {
        name: 'Madurai Government Rajaji Hospital',
        type: 'Hospital',
        address: 'Panagal Road, Goripalayam',
        city: 'Madurai',
        phone: '+91-452-253-2535',
        emergency_phone: '108',
        latitude: 9.9277,
        longitude: 78.1337,
        verified: 1,
        operating_hours: '24/7 Trauma Care',
        notes: 'Regional tertiary trauma and burn emergency center.',
        created_at: now,
      },
      {
        name: 'Coimbatore Medical College Hospital Emergency Wing',
        type: 'Hospital',
        address: 'Trichy Road, Gopalapuram',
        city: 'Coimbatore',
        phone: '+91-422-230-1393',
        emergency_phone: '108',
        latitude: 10.9963,
        longitude: 76.9686,
        verified: 1,
        operating_hours: '24/7 Emergency',
        notes: 'Multi-specialty trauma and emergency triage.',
        created_at: now,
      },
      {
        name: 'Peelamedu Fire & Rescue Station',
        type: 'Fire Station',
        address: 'Avinashi Road, Peelamedu',
        city: 'Coimbatore',
        phone: '+91-422-257-2101',
        emergency_phone: '101',
        latitude: 11.0282,
        longitude: 77.0117,
        verified: 1,
        operating_hours: '24/7 Fire & Rescue',
        notes: 'Industrial and structural fire response.',
        created_at: now,
      },
      {
        name: 'Adyar Volunteer Flood Relief & Boat Unit',
        type: 'Disaster Relief Center',
        address: 'LB Road Community Hall, Adyar',
        city: 'Chennai',
        phone: '+91-44-2441-0199',
        emergency_phone: null,
        latitude: 13.0067,
        longitude: 80.2565,
        verified: 0,
        operating_hours: 'Monsoon Activation / Community',
        notes: 'Community-submitted relief point; pending municipal verification.',
        created_at: now,
      },
      {
        name: 'Anna Nagar Community First-Aid & Ambulance Point',
        type: 'Ambulance',
        address: '2nd Avenue Service Lane, Anna Nagar',
        city: 'Chennai',
        phone: '+91-44-2621-8844',
        emergency_phone: null,
        latitude: 13.085,
        longitude: 80.2101,
        verified: 0,
        operating_hours: '06:00 - 23:00',
        notes: 'Neighborhood volunteer ambulance listing; awaiting official credential check.',
        created_at: now,
      },
      {
        name: 'Velachery Citizen Blood Donor Network',
        type: 'Blood Bank',
        address: '100 Feet Bypass Road, Velachery',
        city: 'Chennai',
        phone: '+91-44-2243-7721',
        emergency_phone: null,
        latitude: 12.9792,
        longitude: 80.2209,
        verified: 0,
        operating_hours: 'On-Call Volunteer Network',
        notes: 'Unverified community donor coordination desk.',
        created_at: now,
      },
    ];

    const tx = db.transaction((items: typeof seedResources) => {
      for (const item of items) {
        insertResource.run(item);
      }
    });
    tx(seedResources);
  }

  const reportCountRow = db.prepare('SELECT COUNT(*) as count FROM reports').get() as { count: number };
  if (reportCountRow.count === 0) {
    const t1 = new Date(Date.now() - 1000 * 60 * 145).toISOString();
    const t2 = new Date(Date.now() - 1000 * 60 * 90).toISOString();
    const t3 = new Date(Date.now() - 1000 * 60 * 25).toISOString();

    const insertReport = db.prepare(`
      INSERT INTO reports (id, reporter_name, category, urgency, description, location_text, latitude, longitude, incident_datetime, contact_info, image_path, status, assigned_unit, ai_summary, created_at, updated_at)
      VALUES (@id, @reporter_name, @category, @urgency, @description, @location_text, @latitude, @longitude, @incident_datetime, @contact_info, @image_path, @status, @assigned_unit, @ai_summary, @created_at, @updated_at)
    `);
    const insertHistory = db.prepare(`
      INSERT INTO report_history (report_id, status, note, updated_by, created_at)
      VALUES (@report_id, @status, @note, @updated_by, @created_at)
    `);
    const insertNotification = db.prepare(`
      INSERT INTO notifications (title, message, level, report_id, is_read, created_at)
      VALUES (@title, @message, @level, @report_id, @is_read, @created_at)
    `);

    const sampleReports = [
      {
        id: 'EMG-2026-1042A',
        reporter_name: 'Karthik Subramanian',
        category: 'Road Accident',
        urgency: 'High',
        description: 'Two-wheeler collision near Kathipara Flyover ramp. One rider has leg injury and traffic lane is partially obstructed.',
        location_text: 'Kathipara Flyover North Ramp, Guindy, Chennai',
        latitude: 13.0068,
        longitude: 80.2007,
        incident_datetime: t1,
        contact_info: '+91-98400-11223',
        image_path: null,
        status: 'In Progress',
        assigned_unit: 'Traffic Patrol Unit 14 & 108 Unit 07',
        ai_summary: 'Road accident with single injured rider and partial lane blockage; emergency medical & traffic clearance advised.',
        created_at: t1,
        updated_at: t2,
      },
      {
        id: 'EMG-2026-1043B',
        reporter_name: null,
        category: 'Utility Hazard',
        urgency: 'Critical',
        description: 'Sparking overhead electrical transformer emitting thick smoke next to a crowded bus shelter.',
        location_text: 'T. Nagar Bus Terminus Entrance, Chennai',
        latitude: 13.0389,
        longitude: 80.2337,
        incident_datetime: t3,
        contact_info: null,
        image_path: null,
        status: 'Pending',
        assigned_unit: null,
        ai_summary: 'Live electrical transformer hazard in high-pedestrian zone; keep bystanders back 15 meters and alert power/fire utility.',
        created_at: t3,
        updated_at: t3,
      },
      {
        id: 'EMG-2026-1039C',
        reporter_name: 'Meenakshi Sundaram',
        category: 'Natural Disaster',
        urgency: 'Moderate',
        description: 'Waist-deep stormwater stagnation blocking residential street access after heavy rainfall; senior citizens inside ground-floor homes.',
        location_text: 'Velachery 3rd Main Road, Chennai',
        latitude: 12.9765,
        longitude: 80.2212,
        incident_datetime: t1,
        contact_info: '+91-98401-44556',
        image_path: null,
        status: 'Resolved',
        assigned_unit: 'Corporation Drainage & Relief Team B',
        ai_summary: 'Localized urban flooding affecting senior citizens; drainage pumping and shelter check completed.',
        created_at: t1,
        updated_at: t2,
      },
    ];

    const txReports = db.transaction(() => {
      for (const r of sampleReports) {
        insertReport.run(r);
        insertHistory.run({
          report_id: r.id,
          status: 'Pending',
          note: 'Incident report logged into the AI Emergency Report Agent system.',
          updated_by: 'System Intake',
          created_at: r.created_at,
        });
        if (r.status === 'In Progress') {
          insertHistory.run({
            report_id: r.id,
            status: 'In Progress',
            note: 'Assigned to Traffic Patrol Unit 14 & 108 Unit 07 for on-site verification and medical support.',
            updated_by: 'Operations Admin',
            created_at: r.updated_at,
          });
        } else if (r.status === 'Resolved') {
          insertHistory.run({
            report_id: r.id,
            status: 'In Progress',
            note: 'Pump unit dispatched to clear water stagnation.',
            updated_by: 'Operations Admin',
            created_at: t2,
          });
          insertHistory.run({
            report_id: r.id,
            status: 'Resolved',
            note: 'Water cleared and residents confirmed safe.',
            updated_by: 'Operations Admin',
            created_at: r.updated_at,
          });
        }
      }

      insertNotification.run({
        title: 'New Critical Utility Hazard',
        message: 'Report EMG-2026-1043B at T. Nagar Bus Terminus requires immediate coordinator review.',
        level: 'alert',
        report_id: 'EMG-2026-1043B',
        is_read: 0,
        created_at: t3,
      });
      insertNotification.run({
        title: 'Status Updated: In Progress',
        message: 'Report EMG-2026-1042A assigned to Traffic Patrol Unit 14 & 108 Unit 07.',
        level: 'info',
        report_id: 'EMG-2026-1042A',
        is_read: 0,
        created_at: t2,
      });
    });

    txReports();
  }
}

seedInitialData();

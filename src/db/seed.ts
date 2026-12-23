import type { DatabaseSync } from "node:sqlite";
import { hashPassword } from "../lib/auth/password";
import { addDaysISO, todayISO } from "../lib/utils";

export function seedDatabase(db: DatabaseSync, force = false): boolean {
  const existing = db.prepare("SELECT COUNT(*) as cnt FROM users").get() as { cnt: number };
  if (existing.cnt > 0 && !force) {
    return false;
  }

  if (force) {
    db.exec(`
      PRAGMA foreign_keys = OFF;
      DELETE FROM activity_logs;
      DELETE FROM payments;
      DELETE FROM bill_items;
      DELETE FROM bills;
      DELETE FROM admissions;
      DELETE FROM appointments;
      DELETE FROM beds;
      DELETE FROM rooms;
      DELETE FROM wards;
      DELETE FROM patients;
      DELETE FROM doctors;
      DELETE FROM departments;
      DELETE FROM users;
      DELETE FROM hospital_settings;
      DELETE FROM sqlite_sequence;
      PRAGMA foreign_keys = ON;
    `);
  }

  const today = todayISO();
  const year = today.slice(0, 4);

  db.exec("BEGIN TRANSACTION");
  try {
    // 1. Hospital Settings
    const insertSetting = db.prepare(
      "INSERT INTO hospital_settings (key, value) VALUES (?, ?)"
    );
    const settings: [string, string][] = [
      ["hospital_name", "Carewell Hospital"],
      ["hospital_tagline", "Multi-Speciality Medical Centre"],
      ["address", "24 Civil Lines, Station Road, Lucknow, Uttar Pradesh 226001"],
      ["phone", "+91 522 4018 200"],
      ["email", "admin@carewell.in"],
      ["gst_number", "09AABCC4321K1Z5"],
      ["default_tax_rate", "0"],
      ["registration_prefix", "PT"],
      ["shift_handover_note", "Night shift nursing handover at 20:00 hrs — Ward 4 ICU rounds at 21:30."],
    ];
    for (const [k, v] of settings) insertSetting.run(k, v);

    // 2. Staff Users (Real salted scrypt hashes)
    const insertUser = db.prepare(`
      INSERT INTO users (email, name, role, department, phone, password_hash, active)
      VALUES (?, ?, ?, ?, ?, ?, 1)
    `);
    insertUser.run(
      "admin@carewell.in",
      "Dr. Arjun Deshmukh",
      "admin",
      "Administration",
      "+91 98390 11220",
      hashPassword("Admin@123")
    );
    const docUserRes = insertUser.run(
      "doctor@carewell.in",
      "Dr. Ananya Mishra",
      "doctor",
      "Cardiology",
      "+91 98390 22331",
      hashPassword("Doctor@123")
    );
    insertUser.run(
      "reception@carewell.in",
      "Kavita Nair",
      "receptionist",
      "Front Desk",
      "+91 98390 33442",
      hashPassword("Staff@123")
    );
    insertUser.run(
      "billing@carewell.in",
      "Suresh Iyer",
      "billing",
      "Accounts & Billing",
      "+91 98390 44553",
      hashPassword("Bill@123")
    );

    // 3. Departments
    const insertDept = db.prepare(
      "INSERT INTO departments (name, code, floor, description, active) VALUES (?, ?, ?, ?, 1)"
    );
    const deptData = [
      ["General Medicine", "MED", "Ground Floor", "Primary internal medicine, diagnostics, and outpatient care"],
      ["Cardiology", "CARD", "2nd Floor", "Interventional and preventive cardiac care unit"],
      ["Orthopedics", "ORTH", "2nd Floor", "Joint replacement, trauma care, and physiotherapy"],
      ["Pediatrics", "PED", "1st Floor", "Neonatal, infant, and adolescent healthcare"],
      ["Gynecology", "GYN", "1st Floor", "Obstetrics, maternity, and women's health services"],
      ["Neurology", "NEUR", "3rd Floor", "Stroke care, neurodiagnostics, and clinical neurology"],
      ["Emergency & Critical Care", "EMER", "Ground Floor", "24x7 trauma triage, stabilization, and ICU escalation"],
    ];
    const deptIds: Record<string, number> = {};
    for (const [name, code, floor, desc] of deptData) {
      const res = insertDept.run(name, code, floor, desc);
      deptIds[name] = Number(res.lastInsertRowid);
    }

    // 4. Doctors
    const insertDoc = db.prepare(`
      INSERT INTO doctors (code, user_id, name, department_id, specialization, phone, email, consultation_fee, available_days, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const docData: [string, number | null, string, string, string, string, string, number, string, string][] = [
      ["DR-101", Number(docUserRes.lastInsertRowid), "Dr. Ananya Mishra", "Cardiology", "Interventional Cardiology", "+91 94150 10101", "ananya.mishra@carewell.in", 900, "Mon - Fri", "Active"],
      ["DR-102", null, "Dr. Rajiv Saxena", "General Medicine", "Internal Medicine & Diabetology", "+91 94150 10102", "rajiv.saxena@carewell.in", 600, "Mon - Sat", "Active"],
      ["DR-103", null, "Dr. Neha Kapoor", "Pediatrics", "General Pediatrics & Neonatology", "+91 94150 10103", "neha.kapoor@carewell.in", 700, "Mon - Sat", "Active"],
      ["DR-104", null, "Dr. Imtiaz Ahmed", "Orthopedics", "Spine & Joint Replacement", "+91 94150 10104", "imtiaz.ahmed@carewell.in", 850, "Tue - Sat", "On Leave"],
      ["DR-105", null, "Dr. Sunita Rao", "Gynecology", "Obstetrics & High-Risk Pregnancy", "+91 94150 10105", "sunita.rao@carewell.in", 750, "Mon - Fri", "Active"],
      ["DR-106", null, "Dr. Vikram Joshi", "Neurology", "Stroke & Movement Disorders", "+91 94150 10106", "vikram.joshi@carewell.in", 1000, "Mon - Fri", "Active"],
      ["DR-107", null, "Dr. Meera Pandey", "General Medicine", "Pulmonology & Critical Medicine", "+91 94150 10107", "meera.pandey@carewell.in", 650, "Mon - Sat", "Active"],
      ["DR-108", null, "Dr. Raghav Kulkarni", "Orthopedics", "Sports Injury & Arthroscopy", "+91 94150 10108", "raghav.kulkarni@carewell.in", 800, "Mon - Sat", "Active"],
      ["DR-109", null, "Dr. Farah Siddiqui", "Emergency & Critical Care", "Emergency Medicine & Trauma", "+91 94150 10109", "farah.siddiqui@carewell.in", 800, "Mon - Sun", "Active"],
      ["DR-110", null, "Dr. Deepak Menon", "Cardiology", "Non-Invasive Cardiology", "+91 94150 10110", "deepak.menon@carewell.in", 850, "Wed - Sun", "Active"],
    ];
    const docIds: number[] = [];
    const docDeptIds: number[] = [];
    for (const d of docData) {
      const deptId = deptIds[d[3]];
      const res = insertDoc.run(d[0], d[1], d[2], deptId, d[4], d[5], d[6], d[7], d[8], d[9]);
      docIds.push(Number(res.lastInsertRowid));
      docDeptIds.push(deptId);
    }

    // 5. Wards, Rooms & Beds
    const insertWard = db.prepare(
      "INSERT INTO wards (name, code, floor, ward_type, daily_rate, description) VALUES (?, ?, ?, ?, ?, ?)"
    );
    const insertRoom = db.prepare(
      "INSERT INTO rooms (ward_id, room_number, room_type, floor, capacity) VALUES (?, ?, ?, ?, ?)"
    );
    const insertBed = db.prepare(
      "INSERT INTO beds (room_id, ward_id, bed_number, bed_type, daily_rate, status) VALUES (?, ?, ?, ?, ?, ?)"
    );

    const wardSpecs = [
      {
        name: "General Ward A",
        code: "GWA",
        floor: "1st Floor",
        ward_type: "General",
        daily_rate: 1500,
        description: "Multi-bed general inpatient ward for medical and post-op observation",
        rooms: [
          { num: "101", type: "General Bay", beds: ["GWA-101-A", "GWA-101-B", "GWA-101-C", "GWA-101-D"] },
          { num: "102", type: "General Bay", beds: ["GWA-102-A", "GWA-102-B", "GWA-102-C", "GWA-102-D"] },
          { num: "103", type: "General Bay", beds: ["GWA-103-A", "GWA-103-B", "GWA-103-C", "GWA-103-D"] },
        ],
      },
      {
        name: "Semi-Private Ward B",
        code: "SPB",
        floor: "2nd Floor",
        ward_type: "Semi-Private",
        daily_rate: 3200,
        description: "Twin-sharing air-conditioned rooms with attached nursing call",
        rooms: [
          { num: "201", type: "Twin Sharing", beds: ["SPB-201-A", "SPB-201-B"] },
          { num: "202", type: "Twin Sharing", beds: ["SPB-202-A", "SPB-202-B"] },
          { num: "203", type: "Twin Sharing", beds: ["SPB-203-A", "SPB-203-B"] },
          { num: "204", type: "Twin Sharing", beds: ["SPB-204-A", "SPB-204-B"] },
        ],
      },
      {
        name: "Private Suites",
        code: "PVT",
        floor: "3rd Floor",
        ward_type: "Private",
        daily_rate: 5800,
        description: "Single occupancy private rooms with attendant seating",
        rooms: [
          { num: "301", type: "Deluxe Single", beds: ["PVT-301"] },
          { num: "302", type: "Deluxe Single", beds: ["PVT-302"] },
          { num: "303", type: "Deluxe Single", beds: ["PVT-303"] },
          { num: "304", type: "Executive Suite", beds: ["PVT-304"] },
          { num: "305", type: "Executive Suite", beds: ["PVT-305"] },
          { num: "306", type: "Deluxe Single", beds: ["PVT-306"] },
        ],
      },
      {
        name: "Intensive Care Unit",
        code: "ICU",
        floor: "4th Floor",
        ward_type: "ICU",
        daily_rate: 9500,
        description: "High-dependency cardiac, neuro, and ventilator-enabled ICU",
        rooms: [
          { num: "401", type: "ICU Bay 1", beds: ["ICU-01", "ICU-02", "ICU-03"] },
          { num: "402", type: "ICU Bay 2", beds: ["ICU-04", "ICU-05", "ICU-06"] },
          { num: "403", type: "Isolation ICU", beds: ["ICU-07", "ICU-08"] },
        ],
      },
    ];

    const bedLookup: Record<string, { id: number; wardId: number; roomId: number; rate: number }> = {};
    for (const w of wardSpecs) {
      const wRes = insertWard.run(w.name, w.code, w.floor, w.ward_type, w.daily_rate, w.description);
      const wardId = Number(wRes.lastInsertRowid);
      for (const r of w.rooms) {
        const rRes = insertRoom.run(wardId, r.num, r.type, w.floor, r.beds.length);
        const roomId = Number(rRes.lastInsertRowid);
        for (const bNum of r.beds) {
          const bedType =
            w.code === "ICU"
              ? bNum === "ICU-07" || bNum === "ICU-08"
                ? "Isolation Ventilator"
                : "ICU Ventilator"
              : w.code === "PVT"
              ? r.type
              : w.code === "SPB"
              ? "Semi-Private AC"
              : "Standard";
          const bRes = insertBed.run(roomId, wardId, bNum, bedType, w.daily_rate, "Available");
          bedLookup[bNum] = {
            id: Number(bRes.lastInsertRowid),
            wardId,
            roomId,
            rate: w.daily_rate,
          };
        }
      }
    }

    // Mark 2 beds under maintenance
    db.prepare("UPDATE beds SET status = 'Maintenance' WHERE bed_number IN ('GWA-103-D', 'SPB-204-B')").run();

    // 6. Patients (24 realistic fictional patients)
    const insertPatient = db.prepare(`
      INSERT INTO patients (
        patient_code, full_name, dob, gender, blood_group, phone, email,
        address, emergency_contact_name, emergency_contact_phone, registration_date, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const patientRows: [string, string, string, string, string, string, string, string, string, string, string, string][] = [
      ["PT-1001", "Rohit Verma", "1984-03-14", "Male", "B+", "9415001122", "rohit.verma@example.in", "18 Gomti Nagar, Lucknow", "Sonia Verma", "9415001199", addDaysISO(today, -54), "Known mild hypertension"],
      ["PT-1002", "Sunita Devi", "1968-11-02", "Female", "O+", "9936220091", "sunita.devi@example.in", "42 Aliganj Sector C, Lucknow", "Ramesh Prasad", "9936220092", addDaysISO(today, -49), "Type 2 diabetes, insulin-managed"],
      ["PT-1003", "Imran Khan", "1995-07-19", "Male", "A+", "9839112200", "imran.k@example.in", "7 Aminabad Road, Lucknow", "Tariq Khan", "9839112201", addDaysISO(today, -44), "No known allergies"],
      ["PT-1004", "Priya Srivastava", "1999-01-25", "Female", "AB+", "9451887766", "priya.s@example.in", "114 Indira Nagar, Lucknow", "Alok Srivastava", "9451887760", addDaysISO(today, -40), "Seasonal asthma"],
      ["PT-1005", "Mohan Lal", "1959-09-08", "Male", "O-", "9005441230", "mohan.lal@example.in", "9 Hazratganj, Lucknow", "Dinesh Lal", "9005441231", addDaysISO(today, -36), "Post-CABG follow-up (2024)"],
      ["PT-1006", "Kavita Yadav", "1990-04-30", "Female", "B+", "9721003344", "kavita.y@example.in", "55 Rajajipuram, Lucknow", "Sanjay Yadav", "9721003345", addDaysISO(today, -32), "Allergic to penicillin"],
      ["PT-1007", "Aarav Tiwari", "2020-06-12", "Male", "A+", "9889554411", "tiwari.family@example.in", "29 Mahanagar, Lucknow", "Ankita Tiwari", "9889554412", addDaysISO(today, -28), "Routine pediatric vaccination"],
      ["PT-1008", "Harish Chandra Gupta", "1954-12-22", "Male", "B-", "9415223311", "hc.gupta@example.in", "88 Jankipuram, Lucknow", "Vivek Gupta", "9415223312", addDaysISO(today, -24), "Cardiac monitoring advised"],
      ["PT-1009", "Meenakshi Iyer", "1977-08-17", "Female", "O+", "9838445566", "meenakshi.i@example.in", "15 Vibhuti Khand, Lucknow", "Karthik Iyer", "9838445567", addDaysISO(today, -21), "Hypothyroidism"],
      ["PT-1010", "Sandeep Shukla", "1988-02-09", "Male", "A-", "9140112233", "sandeep.s@example.in", "63 Ashiyana Colony, Lucknow", "Pooja Shukla", "9140112234", addDaysISO(today, -18), "Right knee ligament tear"],
      ["PT-1011", "Zoya Ansari", "1993-10-05", "Female", "AB-", "9793221144", "zoya.a@example.in", "102 Chowk, Lucknow", "Nadeem Ansari", "9793221145", addDaysISO(today, -16), "Prenatal checkup — 3rd trimester"],
      ["PT-1012", "Rajendra Singh", "1964-05-27", "Male", "O+", "9415778899", "r.singh@example.in", "4 Cantt Road, Lucknow", "Pratap Singh", "9415778800", addDaysISO(today, -13), "Chronic kidney disease stage 2"],
      ["PT-1013", "Anjali Mishra", "1986-09-14", "Female", "B+", "9554332211", "anjali.m@example.in", "71 Vikas Nagar, Lucknow", "Rohit Mishra", "9554332212", addDaysISO(today, -11), "Migraine episodes"],
      ["PT-1014", "Devendra Kumar", "1972-01-11", "Male", "A+", "9839667788", "devendra.k@example.in", "33 Alambagh, Lucknow", "Seema Kumar", "9839667789", addDaysISO(today, -9), "COPD exacerbation risk"],
      ["PT-1015", "Shruti Bansal", "2001-03-03", "Female", "O+", "9616554433", "shruti.b@example.in", "21 Nirala Nagar, Lucknow", "Manoj Bansal", "9616554434", addDaysISO(today, -7), "No chronic conditions"],
      ["PT-1016", "Vikash Tripathi", "1981-07-28", "Male", "B+", "9450998877", "vikash.t@example.in", "47 Eldeco Greens, Lucknow", "Neha Tripathi", "9450998878", addDaysISO(today, -6), "Lower back disc bulge"],
      ["PT-1017", "Fatima Begum", "1962-04-16", "Female", "A+", "9919443322", "fatima.b@example.in", "19 Kaiserbagh, Lucknow", "Salman Ali", "9919443323", addDaysISO(today, -5), "Post-stroke rehab follow-up"],
      ["PT-1018", "Nikhil Rastogi", "1992-11-29", "Male", "AB+", "9721889900", "nikhil.r@example.in", "80 Gomti Nagar Ext, Lucknow", "Ritu Rastogi", "9721889901", addDaysISO(today, -4), "Annual executive health check"],
      ["PT-1019", "Lakshmi Narayan", "1951-08-06", "Male", "O+", "9415660011", "lakshmi.n@example.in", "11 Butler Colony, Lucknow", "Arvind Narayan", "9415660012", addDaysISO(today, -3), "Atrial fibrillation, on warfarin"],
      ["PT-1020", "Diya Sengupta", "2018-02-19", "Female", "B+", "9838119922", "sengupta.home@example.in", "54 Kapoorthala, Lucknow", "Suman Sengupta", "9838119923", addDaysISO(today, -2), "Mild persistent wheeze"],
      ["PT-1021", "Pankaj Rawat", "1979-10-12", "Male", "A+", "9005118833", "pankaj.r@example.in", "12 Sarojini Nagar, Lucknow", "Kiran Rawat", "9005118834", addDaysISO(today, -2), "Acute chest discomfort evaluation"],
      ["PT-1022", "Nandini Dubey", "1996-06-21", "Female", "O-", "9451223344", "nandini.d@example.in", "38 Telibagh, Lucknow", "Amit Dubey", "9451223345", addDaysISO(today, -1), "Anemia management"],
      ["PT-1023", "Gaurav Chaturvedi", "1985-12-03", "Male", "B+", "9889776655", "gaurav.c@example.in", "27 Faizabad Road, Lucknow", "Swati Chaturvedi", "9889776656", today, "Fever and viral panel requested"],
      ["PT-1024", "Rekha Sharma", "1974-05-09", "Female", "A+", "9415334455", "rekha.s@example.in", "66 Indira Nagar, Lucknow", "Mahesh Sharma", "9415334456", today, "Osteoarthritis knee consultation"],
    ];

    const patientIds: number[] = [];
    for (const p of patientRows) {
      const res = insertPatient.run(...p);
      patientIds.push(Number(res.lastInsertRowid));
    }

    // 7. Admissions (9 currently Admitted mapped to 9 unique beds + 3 Discharged)
    const insertAdm = db.prepare(`
      INSERT INTO admissions (
        admission_code, patient_id, doctor_id, department_id, ward_id, room_id, bed_id,
        admission_date, expected_discharge_date, actual_discharge_date, admission_type,
        diagnosis, discharge_notes, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const activeAdmissionsSpec: [string, number, number, string, number, number | null, string, string][] = [
      ["ADM-2001", 1, 1, "SPB-201-A", -6, 1, "Elective", "Uncontrolled hypertension with mild chest tightness"],
      ["ADM-2002", 4, 0, "ICU-01", -5, 2, "Emergency", "Acute coronary syndrome — post-angioplasty monitoring"],
      ["ADM-2003", 7, 5, "ICU-02", -4, 3, "Emergency", "Acute ischemic stroke, right hemiparesis"],
      ["ADM-2004", 9, 7, "PVT-301", -4, 2, "Elective", "ACL reconstruction recovery and physiotherapy"],
      ["ADM-2005", 10, 4, "PVT-302", -3, 1, "Elective", "Observation for elevated BP in 36-week pregnancy"],
      ["ADM-2006", 13, 6, "GWA-101-A", -3, 3, "Emergency", "COPD exacerbation requiring nebulization & oxygen"],
      ["ADM-2007", 16, 5, "SPB-202-A", -2, 4, "Transfer", "Post-stroke rehabilitation and neuro-assessment"],
      ["ADM-2008", 18, 9, "ICU-04", -2, 2, "Emergency", "Atrial fibrillation with rapid ventricular response"],
      ["ADM-2009", 20, 0, "GWA-101-B", -1, 3, "Observation", "Chest pain rule-out; serial troponin monitoring"],
    ];

    const admIds: number[] = [];
    for (const [code, pIdx, dIdx, bedNum, admOff, expOff, admType, diag] of activeAdmissionsSpec) {
      const b = bedLookup[bedNum];
      const res = insertAdm.run(
        code,
        patientIds[pIdx],
        docIds[dIdx],
        docDeptIds[dIdx],
        b.wardId,
        b.roomId,
        b.id,
        addDaysISO(today, admOff),
        expOff !== null ? addDaysISO(today, expOff) : null,
        null,
        admType,
        diag,
        null,
        "Admitted"
      );
      const admId = Number(res.lastInsertRowid);
      admIds.push(admId);
      db.prepare("UPDATE beds SET status = 'Occupied', current_admission_id = ?, updated_at = datetime('now') WHERE id = ?").run(
        admId,
        b.id
      );
    }

    // Discharged admissions (beds remain Available)
    const dischargedSpec: [string, number, number, string, number, number, string, string, string][] = [
      ["ADM-1998", 0, 1, "GWA-102-A", -25, -21, "Observation", "Acute viral gastroenteritis & dehydration", "Recovered well. Oral hydration advised."],
      ["ADM-1999", 5, 4, "PVT-303", -18, -14, "Elective", "Laparoscopic ovarian cystectomy", "Surgical site clean; follow-up in 10 days."],
      ["ADM-2000", 11, 1, "SPB-203-A", -12, -8, "Emergency", "Hypertensive urgency & renal workup", "BP stabilized on adjusted medication."],
    ];
    for (const [code, pIdx, dIdx, bedNum, admOff, disOff, admType, diag, notes] of dischargedSpec) {
      const b = bedLookup[bedNum];
      const res = insertAdm.run(
        code,
        patientIds[pIdx],
        docIds[dIdx],
        docDeptIds[dIdx],
        b.wardId,
        b.roomId,
        b.id,
        addDaysISO(today, admOff),
        addDaysISO(today, disOff),
        addDaysISO(today, disOff),
        admType,
        diag,
        notes,
        "Discharged"
      );
      admIds.push(Number(res.lastInsertRowid));
    }

    // 8. Appointments (past, today, upcoming)
    const insertAppt = db.prepare(`
      INSERT INTO appointments (
        appointment_code, patient_id, doctor_id, department_id, appointment_date, slot_time,
        appointment_type, reason, status, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const apptSpecs: [number, number, number, string, string, string, string][] = [
      // Past appointments
      [0, 1, -12, "09:30", "Follow-up", "Blood pressure review", "Completed"],
      [2, 7, -10, "10:00", "New Consultation", "Right shoulder pain", "Completed"],
      [3, 4, -8, "11:00", "Health Checkup", "Annual wellness screening", "Completed"],
      [6, 2, -6, "14:00", "Follow-up", "Pediatric immunization booster", "Completed"],
      [8, 6, -5, "15:00", "New Consultation", "Persistent dry cough", "Completed"],
      [12, 5, -4, "11:30", "New Consultation", "Frequent migraine aura", "Completed"],
      [14, 1, -3, "10:30", "New Consultation", "Fever & fatigue for 3 days", "No-show"],
      [15, 7, -2, "12:00", "Follow-up", "Lumbar spine MRI review", "Completed"],
      [17, 0, -1, "09:00", "Health Checkup", "Cardiac risk assessment", "Completed"],
      [19, 2, -1, "15:30", "Follow-up", "Childhood asthma inhaler review", "Cancelled"],
      // Today's appointments (8 realistic entries)
      [22, 1, 0, "09:00", "New Consultation", "High fever and body ache", "Completed"],
      [23, 7, 0, "09:30", "New Consultation", "Bilateral knee osteoarthritis", "Completed"],
      [11, 0, 0, "10:30", "Follow-up", "Echo & lipid profile review", "Confirmed"],
      [14, 6, 0, "11:00", "Follow-up", "Allergy medication follow-up", "Confirmed"],
      [12, 5, 0, "12:00", "Follow-up", "Migraine prophylaxis check", "Scheduled"],
      [21, 4, 0, "14:30", "New Consultation", "Iron deficiency anemia workup", "Confirmed"],
      [6, 2, 0, "15:00", "Follow-up", "Growth & nutrition review", "Scheduled"],
      [19, 2, 0, "16:00", "Emergency", "Acute wheezing episode", "Scheduled"],
      // Upcoming appointments
      [0, 9, 1, "09:30", "Follow-up", "TMT stress test discussion", "Confirmed"],
      [2, 1, 1, "10:30", "New Consultation", "Routine health certificate", "Scheduled"],
      [3, 4, 2, "11:00", "Follow-up", "Prenatal counseling", "Scheduled"],
      [8, 6, 2, "14:00", "Follow-up", "Thyroid panel reassessment", "Confirmed"],
      [15, 7, 3, "10:00", "Procedure", "Knee physiotherapy evaluation", "Scheduled"],
      [17, 1, 4, "11:30", "Follow-up", "Lipid & glucose report review", "Scheduled"],
      [21, 4, 5, "15:00", "Follow-up", "Repeat hemoglobin check", "Scheduled"],
      [22, 1, 6, "09:00", "Follow-up", "Post-viral recovery check", "Scheduled"],
    ];

    apptSpecs.forEach(([pIdx, dIdx, dayOff, slot, type, reason, status], idx) => {
      insertAppt.run(
        `APT-${1001 + idx}`,
        patientIds[pIdx],
        docIds[dIdx],
        docDeptIds[dIdx],
        addDaysISO(today, dayOff),
        slot,
        type,
        reason,
        status,
        null
      );
    });

    // 9. Bills, Bill Items & Payments
    const insertBill = db.prepare(`
      INSERT INTO bills (
        invoice_number, patient_id, admission_id, bill_date, due_date,
        consultation_charges, room_charges, medication_charges, lab_charges, other_charges,
        subtotal, discount, tax_rate, tax_amount, total_amount, amount_paid, balance_amount,
        status, notes, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertBillItem = db.prepare(`
      INSERT INTO bill_items (bill_id, category, description, quantity, unit_price, amount)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const insertPayment = db.prepare(`
      INSERT INTO payments (
        payment_code, bill_id, amount, payment_method, payment_date, reference_number, notes, recorded_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    interface SeedBillSpec {
      pIdx: number;
      admIdx: number | null;
      dayOff: number;
      consult: number;
      room: number;
      meds: number;
      lab: number;
      other: number;
      discount: number;
      taxRate: number;
      payments: { amount: number; method: string; dayOff: number; ref: string }[];
      note: string;
    }

    const billSpecs: SeedBillSpec[] = [
      { pIdx: 0, admIdx: 9, dayOff: -21, consult: 1800, room: 6000, meds: 2400, lab: 1900, other: 500, discount: 600, taxRate: 0, payments: [{ amount: 12000, method: "Card", dayOff: -21, ref: "TXN-88412" }], note: "Inpatient discharge settlement" },
      { pIdx: 5, admIdx: 10, dayOff: -14, consult: 2500, room: 23200, meds: 6800, lab: 4200, other: 18000, discount: 2000, taxRate: 0, payments: [{ amount: 30000, method: "Bank Transfer", dayOff: -16, ref: "NEFT-44291" }, { amount: 22700, method: "UPI", dayOff: -14, ref: "UPI-992104" }], note: "Surgical package settled" },
      { pIdx: 2, admIdx: null, dayOff: -10, consult: 800, room: 0, meds: 650, lab: 1200, other: 0, discount: 0, taxRate: 0, payments: [{ amount: 2650, method: "UPI", dayOff: -10, ref: "UPI-310942" }], note: "OPD consultation & X-ray" },
      { pIdx: 11, admIdx: 11, dayOff: -8, consult: 2400, room: 12800, meds: 3900, lab: 3600, other: 1000, discount: 700, taxRate: 0, payments: [{ amount: 23000, method: "Card", dayOff: -8, ref: "TXN-90123" }], note: "Hypertensive emergency discharge" },
      { pIdx: 3, admIdx: null, dayOff: -8, consult: 750, room: 0, meds: 420, lab: 2400, other: 0, discount: 0, taxRate: 0, payments: [{ amount: 3570, method: "Cash", dayOff: -8, ref: "" }], note: "Annual wellness panel" },
      { pIdx: 1, admIdx: 0, dayOff: -5, consult: 1800, room: 9600, meds: 3200, lab: 2800, other: 800, discount: 0, taxRate: 0, payments: [{ amount: 10000, method: "UPI", dayOff: -5, ref: "UPI-771203" }], note: "Interim inpatient bill" },
      { pIdx: 4, admIdx: 1, dayOff: -4, consult: 3600, room: 38000, meds: 14500, lab: 8200, other: 45000, discount: 5000, taxRate: 0, payments: [{ amount: 65000, method: "Bank Transfer", dayOff: -4, ref: "RTGS-55301" }], note: "ICU interim bill — angioplasty" },
      { pIdx: 8, admIdx: null, dayOff: -4, consult: 650, room: 0, meds: 580, lab: 950, other: 0, discount: 0, taxRate: 0, payments: [{ amount: 2180, method: "UPI", dayOff: -4, ref: "UPI-881209" }], note: "OPD respiratory consult" },
      { pIdx: 7, admIdx: 2, dayOff: -3, consult: 3000, room: 28500, meds: 9400, lab: 6500, other: 12000, discount: 1400, taxRate: 0, payments: [{ amount: 30000, method: "Card", dayOff: -3, ref: "TXN-94401" }], note: "Neuro ICU interim bill" },
      { pIdx: 9, admIdx: 3, dayOff: -2, consult: 2400, room: 17400, meds: 4800, lab: 2100, other: 28000, discount: 1700, taxRate: 0, payments: [{ amount: 53000, method: "Bank Transfer", dayOff: -2, ref: "NEFT-77610" }], note: "ACL surgery & suite stay" },
      { pIdx: 15, admIdx: null, dayOff: -2, consult: 800, room: 0, meds: 750, lab: 5500, other: 0, discount: 0, taxRate: 0, payments: [{ amount: 7050, method: "Card", dayOff: -2, ref: "TXN-95120" }], note: "MRI lumbar spine & consult" },
      { pIdx: 10, admIdx: 4, dayOff: -1, consult: 1500, room: 11600, meds: 2900, lab: 3100, other: 600, discount: 0, taxRate: 0, payments: [{ amount: 12000, method: "UPI", dayOff: -1, ref: "UPI-109844" }], note: "Maternity observation" },
      { pIdx: 13, admIdx: 5, dayOff: -1, consult: 1300, room: 4500, meds: 3800, lab: 2200, other: 900, discount: 0, taxRate: 0, payments: [], note: "Pending insurance pre-auth" },
      { pIdx: 22, admIdx: null, dayOff: 0, consult: 600, room: 0, meds: 480, lab: 1100, other: 0, discount: 0, taxRate: 0, payments: [{ amount: 2180, method: "UPI", dayOff: 0, ref: "UPI-500112" }], note: "OPD fever panel" },
      { pIdx: 23, admIdx: null, dayOff: 0, consult: 800, room: 0, meds: 620, lab: 1450, other: 0, discount: 100, taxRate: 0, payments: [{ amount: 2770, method: "Cash", dayOff: 0, ref: "" }], note: "Orthopedic OPD & X-ray" },
      { pIdx: 18, admIdx: 7, dayOff: 0, consult: 2550, room: 19000, meds: 6100, lab: 4300, other: 1200, discount: 0, taxRate: 0, payments: [{ amount: 15000, method: "Card", dayOff: 0, ref: "TXN-98311" }], note: "Cardiology ICU advance deposit" },
    ];

    let paySeq = 1001;
    billSpecs.forEach((b, idx) => {
      const subtotal = b.consult + b.room + b.meds + b.lab + b.other;
      const taxable = Math.max(0, subtotal - b.discount);
      const taxAmount = Math.round((taxable * b.taxRate) / 100 * 100) / 100;
      const total = taxable + taxAmount;
      const paid = b.payments.reduce((acc, p) => acc + p.amount, 0);
      const balance = Math.max(0, total - paid);
      const status = balance <= 0 ? "Paid" : paid > 0 ? "Partially Paid" : "Unpaid";
      const invNo = `INV-${year}-${String(1001 + idx).padStart(4, "0")}`;
      const bDate = addDaysISO(today, b.dayOff);
      const dueDate = addDaysISO(bDate, 7);

      const res = insertBill.run(
        invNo,
        patientIds[b.pIdx],
        b.admIdx !== null ? admIds[b.admIdx] : null,
        bDate,
        dueDate,
        b.consult,
        b.room,
        b.meds,
        b.lab,
        b.other,
        subtotal,
        b.discount,
        b.taxRate,
        taxAmount,
        total,
        paid,
        balance,
        status,
        b.note,
        "Suresh Iyer"
      );
      const billId = Number(res.lastInsertRowid);

      const itemRows: [string, string, number, number][] = [
        ["Consultation", "Specialist consultation fees", 1, b.consult],
        ["Room", "Ward / room accommodation charges", 1, b.room],
        ["Medication", "Pharmacy & consumables", 1, b.meds],
        ["Laboratory", "Diagnostics, pathology & imaging", 1, b.lab],
        ["Other", "Procedure & nursing service charges", 1, b.other],
      ];
      for (const [cat, desc, qty, price] of itemRows) {
        if (price > 0) insertBillItem.run(billId, cat, desc, qty, price, qty * price);
      }

      for (const p of b.payments) {
        insertPayment.run(
          `PAY-${paySeq++}`,
          billId,
          p.amount,
          p.method,
          addDaysISO(today, p.dayOff),
          p.ref || null,
          null,
          "Suresh Iyer"
        );
      }
    });

    // 10. Recent Activity Logs
    const insertLog = db.prepare(`
      INSERT INTO activity_logs (entity_type, entity_id, action, description, actor_name)
      VALUES (?, ?, ?, ?, ?)
    `);
    insertLog.run("patient", "PT-1024", "CREATE", "Registered new patient Rekha Sharma", "Kavita Nair");
    insertLog.run("patient", "PT-1023", "CREATE", "Registered new patient Gaurav Chaturvedi", "Kavita Nair");
    insertLog.run("admission", "ADM-2009", "ADMIT", "Admitted Pankaj Rawat to General Ward A (GWA-101-B)", "Dr. Ananya Mishra");
    insertLog.run("payment", "INV-2026-1016", "PAYMENT", "Recorded ₹15,000 card deposit for Lakshmi Narayan", "Suresh Iyer");
    insertLog.run("appointment", "APT-1016", "CONFIRM", "Confirmed appointment for Nandini Dubey at 14:30", "Kavita Nair");
    insertLog.run("bed", "SPB-204-B", "MAINTENANCE", "Marked bed SPB-204-B under maintenance", "Dr. Arjun Deshmukh");

    db.exec("COMMIT");
    return true;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

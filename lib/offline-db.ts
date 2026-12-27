
import { openDB } from "idb";

export type OfflineReport = {
  id?: number;
  full_name: string;
  phone: string;
  emergency_type: string;
  location: string;
  description: string;
  latitude: number | null;
  longitude: number | null;
  created_at: string;
  tracking_token: string;
};

const DB_NAME = "jeevanrakshak-offline";
const STORE_NAME = "pending-reports";

export async function getOfflineDB() {
  return openDB(DB_NAME, 1, {
    upgrade(db) {
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, {
          keyPath: "id",
          autoIncrement: true,
        });
      }
    },
  });
}

export async function saveOfflineReport(
  report: OfflineReport
) {
  const db = await getOfflineDB();
  return db.add(STORE_NAME, report);
}

export async function getOfflineReports() {
  const db = await getOfflineDB();
  return db.getAll(STORE_NAME);
}

export async function deleteOfflineReport(id: number) {
  const db = await getOfflineDB();
  return db.delete(STORE_NAME, id);
}

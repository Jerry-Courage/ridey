import fs from "fs";
import path from "path";

const DATA_FILE = path.join(process.cwd(), "ridey-data.json");

export interface DbUser {
  id: string;
  email: string;
  password_hash: string;
  display_name?: string;
  phone?: string;
  quiet_mode?: boolean;
  is_driver?: boolean;
}

export interface DbRecord {
  id: string;
  user_id: string;
  kind: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  details: any;
  created_at: string;
}

export interface Db {
  users: DbUser[];
  trips: Array<{
    id: string;
    rider_id: string;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    pickup: any;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    dropoff: any;
    fare: number;
    tier: string;
    status: string;
    driver_id?: string;
    created_at?: string;
  }>;
  records: DbRecord[];
}

const init = () => {
  if (!fs.existsSync(DATA_FILE))
    fs.writeFileSync(DATA_FILE, JSON.stringify({ users: [], trips: [], records: [] }));
};

export const getDb = (): Db => {
  init();
  return JSON.parse(fs.readFileSync(DATA_FILE, "utf-8")) as Db;
};

export const saveDb = (db: Db) => fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2));

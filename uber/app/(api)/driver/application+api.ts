import { getRideyUser } from "@/lib/server/accounts";
import { authenticatedClerkUserId, unauthorizedResponse } from "@/lib/server/auth";
import { describeError, getSql } from "@/lib/server/db";

export async function GET(request: Request) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();
  try {
    const user = await getRideyUser(clerkId);
    if (!user) return Response.json({ data: null, documents: [] });
    const sql = getSql();
    const applications = await sql`
      SELECT id, country_code, legal_first_name, legal_last_name, date_of_birth, address,
        license_number, license_expiry, vehicle_type, vehicle_make, vehicle_model, vehicle_year,
        vehicle_color, license_plate, vehicle_seats, status, review_reason, submitted_at,
        reviewed_at, created_at, updated_at
      FROM driver_applications WHERE user_id = ${user.id} LIMIT 1;
    `;
    const application = applications[0] ?? null;
    if (!application)
      return Response.json({ data: null, documents: [], driver: null, activeRide: null });
    const documents = await sql`
      SELECT id, document_type, original_file_name, content_type, file_size_bytes,
        expires_on, status, review_reason, upload_confirmed, uploaded_at, reviewed_at
      FROM driver_documents WHERE application_id = ${application.id} AND deleted_at IS NULL
      ORDER BY uploaded_at DESC, id DESC;
    `;
    const driverRows = await sql`
      SELECT id, is_online, first_name, rating FROM drivers WHERE user_id = ${user.id} LIMIT 1;
    `;
    const driver = driverRows[0] ?? null;
    if (!driver)
      return Response.json({
        data: application,
        documents,
        driver: null,
        activeRide: null,
        stats: null,
        recentTrips: [],
      });
    const [activeRideRows, statsRows, recentTrips] = await Promise.all([
      sql`
        SELECT ride_id, status, origin_address, destination_address, fare_price, currency_code
        FROM rides WHERE driver_id = ${driver.id}
          AND status IN ('accepted', 'driver_arriving', 'in_progress')
        ORDER BY accepted_at DESC LIMIT 1;
      `,
      // "Today" is the last 24 hours: the server doesn't know the driver's time zone.
      sql`
        SELECT COUNT(*)::int AS trips, COALESCE(SUM(fare_price), 0)::float AS earnings,
          MAX(currency_code) AS currency_code,
          COUNT(*) FILTER (WHERE settlement_status NOT IN ('driver_confirmed', 'not_applicable'))::int
            AS unsettled
        FROM rides WHERE driver_id = ${driver.id} AND status = 'completed'
          AND completed_at > NOW() - INTERVAL '24 hours';
      `,
      sql`
        SELECT ride_id, origin_address, destination_address, fare_price, currency_code,
          settlement_status, settlement_method, completed_at
        FROM rides WHERE driver_id = ${driver.id} AND status = 'completed'
        ORDER BY completed_at DESC NULLS LAST LIMIT 5;
      `,
    ]);
    return Response.json({
      data: application,
      documents,
      driver,
      activeRide: activeRideRows[0] ?? null,
      stats: statsRows[0] ?? null,
      recentTrips,
    });
  } catch (error) {
    console.error("Driver application read failed:", describeError(error));
    return Response.json({ error: "Unable to load your driver application." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const clerkId = await authenticatedClerkUserId(request);
  if (!clerkId) return unauthorizedResponse();

  try {
    const body = await request.json();
    const required = [
      "countryCode",
      "firstName",
      "lastName",
      "dateOfBirth",
      "address",
      "licenseNumber",
      "licenseExpiry",
      "vehicleMake",
      "vehicleType",
      "vehicleModel",
      "vehicleYear",
      "vehicleColor",
      "licensePlate",
      "vehicleSeats",
    ];
    if (required.some((field) => body[field] == null || String(body[field]).trim() === "")) {
      return Response.json(
        { error: "Complete every required driver and vehicle detail." },
        { status: 400 },
      );
    }
    const countryCode = String(body.countryCode).trim().toUpperCase();
    const dateOfBirth = String(body.dateOfBirth).trim();
    const birthDate = new Date(`${dateOfBirth}T00:00:00.000Z`);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth) ||
      Number.isNaN(birthDate.valueOf()) ||
      birthDate.toISOString().slice(0, 10) !== dateOfBirth ||
      birthDate > new Date()
    ) {
      return Response.json(
        { error: "Enter a valid date of birth in YYYY-MM-DD format." },
        { status: 400 },
      );
    }
    const licenseExpiry = String(body.licenseExpiry).trim();
    const expiryDate = new Date(`${licenseExpiry}T00:00:00.000Z`);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(licenseExpiry) ||
      Number.isNaN(expiryDate.valueOf()) ||
      expiryDate.toISOString().slice(0, 10) !== licenseExpiry ||
      expiryDate < new Date(new Date().toISOString().slice(0, 10))
    ) {
      return Response.json(
        { error: "Enter a current driving licence expiry date in YYYY-MM-DD format." },
        { status: 400 },
      );
    }
    const year = Number(body.vehicleYear);
    const seats = Number(body.vehicleSeats);
    const vehicleType = String(body.vehicleType).trim().toLowerCase();
    if (
      !/^[A-Z]{2}$/.test(countryCode) ||
      !Number.isInteger(year) ||
      year < 1980 ||
      year > new Date().getFullYear() + 1 ||
      !Number.isInteger(seats) ||
      seats < 1 ||
      seats > 16 ||
      !["car", "bike", "keke"].includes(vehicleType)
    ) {
      return Response.json(
        { error: "Check your country, vehicle year, and seat count." },
        { status: 400 },
      );
    }

    const user = await getRideyUser(clerkId);
    if (!user)
      return Response.json(
        { error: "Your Ridey profile is still syncing. Sign in again and retry." },
        { status: 409 },
      );
    const sql = getSql();
    const existing =
      await sql`SELECT status FROM driver_applications WHERE user_id = ${user.id} LIMIT 1`;
    const currentStatus = existing[0]?.status;
    if (["approved", "suspended", "submitted", "in_review"].includes(currentStatus)) {
      return Response.json(
        { error: "This application cannot be edited while it is approved or under review." },
        { status: 409 },
      );
    }

    const rows = await sql`
      INSERT INTO driver_applications (
        user_id, country_code, legal_first_name, legal_last_name, date_of_birth, address,
        license_number, license_expiry, vehicle_type, vehicle_make, vehicle_model, vehicle_year,
        vehicle_color, license_plate, vehicle_seats, status, review_reason, reviewer_clerk_id,
        submitted_at, reviewed_at, updated_at
      ) VALUES (
        ${user.id}, ${countryCode}, ${String(body.firstName).trim()}, ${String(body.lastName).trim()},
        ${dateOfBirth}, ${String(body.address).trim()}, ${String(body.licenseNumber).trim()},
        ${licenseExpiry}, ${vehicleType}, ${String(body.vehicleMake).trim()}, ${String(body.vehicleModel).trim()},
        ${year}, ${String(body.vehicleColor).trim()}, ${String(body.licensePlate).trim().toUpperCase()},
        ${seats}, 'draft', NULL, NULL, NULL, NULL, NOW()
      )
      ON CONFLICT (user_id) DO UPDATE SET
        country_code = EXCLUDED.country_code,
        legal_first_name = EXCLUDED.legal_first_name,
        legal_last_name = EXCLUDED.legal_last_name,
        date_of_birth = EXCLUDED.date_of_birth,
        address = EXCLUDED.address,
        license_number = EXCLUDED.license_number,
        license_expiry = EXCLUDED.license_expiry,
        vehicle_type = EXCLUDED.vehicle_type,
        vehicle_make = EXCLUDED.vehicle_make,
        vehicle_model = EXCLUDED.vehicle_model,
        vehicle_year = EXCLUDED.vehicle_year,
        vehicle_color = EXCLUDED.vehicle_color,
        license_plate = EXCLUDED.license_plate,
        vehicle_seats = EXCLUDED.vehicle_seats,
        status = 'draft', review_reason = NULL, reviewer_clerk_id = NULL,
        submitted_at = NULL, reviewed_at = NULL, updated_at = NOW()
      RETURNING id, country_code, status;
    `;
    // If an applicant revises their identity or vehicle details, all previously approved
    // documents must be reviewed against the new details before the application can pass.
    await sql`
      UPDATE driver_documents SET status = 'pending', review_reason = NULL, reviewed_at = NULL, reviewer_clerk_id = NULL
      WHERE application_id = ${rows[0].id} AND deleted_at IS NULL;
    `;
    await sql`UPDATE users SET account_intent = 'driver', country_code = ${countryCode} WHERE id = ${user.id}`;
    return Response.json({ data: rows[0] }, { status: 200 });
  } catch (error) {
    console.error("Driver application save failed:", describeError(error));
    return Response.json({ error: "Unable to save your driver application." }, { status: 500 });
  }
}

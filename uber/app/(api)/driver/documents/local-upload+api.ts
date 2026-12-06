import { describeError } from "@/lib/server/db";
import { saveLocalDriverDocument } from "@/lib/server/storage";

export async function PUT(request: Request) {
  if (process.env.NODE_ENV !== "development") return new Response(null, { status: 404 });
  const token = new URL(request.url).searchParams.get("token") ?? "";
  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > 15_000_000) {
    return Response.json({ error: "Document must be 15 MB or smaller." }, { status: 413 });
  }
  try {
    const bytes = new Uint8Array(await request.arrayBuffer());
    if (bytes.byteLength > 15_000_000)
      return Response.json({ error: "Document must be 15 MB or smaller." }, { status: 413 });
    const saved = await saveLocalDriverDocument(
      token,
      request.headers.get("content-type") ?? "",
      bytes,
    );
    if (!saved)
      return Response.json(
        { error: "This local upload link expired or the file did not match its application." },
        { status: 403 },
      );
    return new Response(null, { status: 204 });
  } catch (error) {
    console.error("Local driver document upload failed:", describeError(error));
    return Response.json({ error: "Unable to save this local document." }, { status: 500 });
  }
}

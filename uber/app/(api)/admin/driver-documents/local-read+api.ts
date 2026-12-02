import { readLocalDriverDocument } from "@/lib/server/storage";

export async function GET(request: Request) {
  if (process.env.NODE_ENV !== "development") return new Response(null, { status: 404 });
  const token = new URL(request.url).searchParams.get("token") ?? "";
  const document = await readLocalDriverDocument(token);
  if (!document)
    return Response.json(
      { error: "This private review link expired or the document is unavailable." },
      { status: 404 },
    );
  const body = new ArrayBuffer(document.bytes.byteLength);
  new Uint8Array(body).set(document.bytes);
  return new Response(body, {
    headers: {
      "Content-Type": document.contentType,
      "Content-Disposition": "inline",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

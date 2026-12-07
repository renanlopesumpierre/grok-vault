import path from "node:path";
import { readVaultDir } from "../../../lib/disk";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function GET() {
  const notes = readVaultDir(path.join(process.cwd(), "sample-vault"));
  return Response.json({
    name: "Atelier North",
    disclaimer:
      "Sample data. Atelier North is a fictional design studio. No person, client, or figure in these notes is real.",
    notes,
  });
}

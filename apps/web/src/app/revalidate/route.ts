import { timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";

import { ASSIGNMENTS_TAG } from "@/services/assignment.service";

const secretsMatch = (provided: string | null, expected: string) => {
  if (!provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);

  return a.length === b.length && timingSafeEqual(a, b);
};

export async function POST(request: Request) {
  const secret = process.env.REVALIDATE_SECRET;

  if (!secret || !secretsMatch(request.headers.get("x-revalidate-secret"), secret)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  revalidateTag(ASSIGNMENTS_TAG, { expire: 0 });

  return NextResponse.json({ ok: true });
}

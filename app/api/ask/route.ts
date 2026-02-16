import { NextRequest, NextResponse } from "next/server";
import { ask } from "@/lib/asktra/asktraEngine";

function isRetryableError(error: unknown): boolean {
  const msg = (error instanceof Error ? error.message : String(error)).toLowerCase();
  return (
    msg.includes("503") ||
    msg.includes("unavailable") ||
    msg.includes("high demand") ||
    msg.includes("429") ||
    msg.includes("resource_exhausted") ||
    msg.includes("quota")
  );
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const query = typeof body.query === "string" ? body.query.trim() : "";
    if (!query) {
      return NextResponse.json({ detail: "query required" }, { status: 400 });
    }
    
    // Retry logic for temporary Gemini API issues
    let lastError: Error | null = null;
    const maxAttempts = 3;
    
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const result = await ask(
          query,
          body.include_sources,
          body.dataset_overrides,
          body.prior_context,
          body.image_base64,
          body.image_mime || "image/png"
        );
        return NextResponse.json(result);
      } catch (e) {
        lastError = e instanceof Error ? e : new Error(String(e));
        
        // If it's a retryable error and we have attempts left, wait and retry
        if (attempt < maxAttempts && isRetryableError(e)) {
          const delayMs = 2000 * attempt; // 2s, 4s, 6s
          await new Promise((resolve) => setTimeout(resolve, delayMs));
          continue;
        }
        
        // If it's the last attempt or not retryable, break and handle error
        break;
      }
    }
    
    // Handle final error
    const msg = lastError?.message || "Unknown error";
    
    if (msg.includes("GEMINI_API_KEY") || msg.includes("not set")) {
      return NextResponse.json({ detail: msg }, { status: 503 });
    }
    
    if (isRetryableError(lastError)) {
      return NextResponse.json(
        {
          detail: `Gemini API temporarily unavailable. ${msg}. Wait a minute and try again, or set GEMINI_MODEL=gemini-2.5-flash in .env.local.`,
        },
        { status: 503 }
      );
    }
    
    return NextResponse.json({ detail: msg }, { status: 500 });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ detail: msg }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { generateReconciliationBundle } from "@/lib/asktra/asktraEngine";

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
    
    // Retry logic for temporary Gemini API issues
    let lastError: Error | null = null;
    const maxAttempts = 3;
    
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const bundle = await generateReconciliationBundle({
          inferred_version: body.inferred_version,
          root_cause: body.root_cause,
          contradictions: body.contradictions,
          risk: body.risk,
          fix_steps: body.fix_steps,
          verification: body.verification,
          sources: body.sources,
          truth_gaps: body.truth_gaps,
        }, body.repository);
        return NextResponse.json(bundle);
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
    const status = isRetryableError(lastError) ? 503 : 500;
    
    if (status === 503) {
      return NextResponse.json(
        {
          detail: `Gemini is temporarily overloaded. ${msg}. Wait a minute and try again, or set GEMINI_BUNDLE_MODEL=gemini-2.5-flash in .env.local.`,
        },
        { status: 503 }
      );
    }
    
    return NextResponse.json({ detail: msg }, { status });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ detail: msg }, { status: 500 });
  }
}

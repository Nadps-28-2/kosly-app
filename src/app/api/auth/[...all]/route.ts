import { getAuth } from '@/lib/auth';
import { toNextJsHandler } from 'better-auth/next-js';
import { NextResponse, NextRequest } from 'next/server';

function formatErrorLog(error: any) {
  const err = error;
  const errors = err?.errors || err?.cause?.errors || (err instanceof AggregateError ? err.errors?.map((e: any) => ({ name: e?.name, message: e?.message, code: e?.code })) : undefined);
  return {
    name: err?.name,
    message: err?.message,
    code: err?.code || err?.cause?.code,
    detail: err?.detail || err?.cause?.detail,
    cause: err?.cause?.message || err?.cause,
    errors,
  };
}

export async function GET(request: NextRequest) {
  try {
    const auth = getAuth();
    const handlers = toNextJsHandler(auth);
    return await handlers.GET(request);
  } catch (error: any) {
    const errInfo = formatErrorLog(error);
    console.error('[Auth API Error]', JSON.stringify(errInfo));
    console.error('[Auth API] GET unhandled error:', error?.message, errInfo);
    return NextResponse.json(
      { error: 'Internal Authentication Error', message: error?.message || 'Unknown error occurred' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = getAuth();
    const handlers = toNextJsHandler(auth);
    return await handlers.POST(request);
  } catch (error: any) {
    const errInfo = formatErrorLog(error);
    console.error('[Auth API Error]', JSON.stringify(errInfo));
    console.error('[Auth API] POST unhandled error:', error?.message, errInfo);
    return NextResponse.json(
      { error: 'Internal Authentication Error', message: error?.message || 'Unknown error occurred' },
      { status: 500 }
    );
  }
}

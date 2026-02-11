import { NextRequest, NextResponse } from 'next/server';

export async function GET(request: NextRequest) {
  const headers: Record<string, string> = {};
  request.headers.forEach((value, key) => {
    headers[key] = value;
  });
  
  return NextResponse.json({
    allHeaders: headers,
    authHeader: request.headers.get('authorization'),
    xApiKey: request.headers.get('x-api-key'),
  }, {
    headers: {
      'Access-Control-Allow-Origin': '*',
    },
  });
}

export async function POST(request: NextRequest) {
  const headers: Record<string, string> = {};
  request.headers.forEach((value, key) => {
    headers[key] = value;
  });
  
  return NextResponse.json({
    allHeaders: headers,
    authHeader: request.headers.get('authorization'),
    xApiKey: request.headers.get('x-api-key'),
  }, {
    headers: {
      'Access-Control-Allow-Origin': '*',
    },
  });
}

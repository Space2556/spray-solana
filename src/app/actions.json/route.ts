import { NextResponse } from "next/server";

export const ACTION_CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, Content-Encoding, Accept-Encoding, X-Accept-Action-Version, X-Accept-Blockchain-Ids",
  "Access-Control-Expose-Headers": "X-Action-Version, X-Blockchain-Ids",
  "X-Action-Version": "2.2.1",
  "X-Blockchain-Ids": "solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1",
};

export async function GET() {
  return NextResponse.json(
    {
      rules: [
        {
          pathPattern: "/event/*",
          apiPath: "/api/actions/spray/*",
        },
        {
          pathPattern: "/api/actions/spray/**",
          apiPath: "/api/actions/spray/**",
        },
      ],
    },
    { status: 200, headers: ACTION_CORS_HEADERS }
  );
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: ACTION_CORS_HEADERS });
}

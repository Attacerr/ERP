import type { NextFunction, Request, Response } from "express";
import { unauthorized } from "../lib/errors";
import { supabase } from "../supabase";

/**
 * Verifies the Supabase access token sent as `Authorization: Bearer <token>`
 * and attaches the user to `request.auth`.
 */
export async function requireAuth(
  request: Request,
  _response: Response,
  next: NextFunction,
) {
  const header = request.headers.authorization;
  const token = header?.startsWith("Bearer ") ? header.slice(7) : undefined;

  if (!token) {
    throw unauthorized();
  }

  const { data, error } = await supabase.auth.getUser(token);

  if (error || !data.user) {
    throw unauthorized("Invalid or expired session");
  }

  request.auth = { userId: data.user.id, email: data.user.email ?? "" };
  next();
}

export function getAuth(request: Request) {
  if (!request.auth) {
    throw unauthorized();
  }
  return request.auth;
}

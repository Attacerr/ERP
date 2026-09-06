export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export const badRequest = (code: string, message: string) =>
  new HttpError(400, code, message);
export const unauthorized = (message = "Authentication required") =>
  new HttpError(401, "unauthorized", message);
export const forbidden = (message = "You do not have access to this resource") =>
  new HttpError(403, "forbidden", message);
export const notFound = (message = "Not found") =>
  new HttpError(404, "not_found", message);
export const conflict = (code: string, message: string) =>
  new HttpError(409, code, message);

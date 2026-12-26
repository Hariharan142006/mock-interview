import { NextFunction, Request, Response } from 'express';

type AsyncRouteHandler<T extends Request = Request> = (
  req: T,
  res: Response,
  next: NextFunction
) => Promise<void>;

export function asyncHandler<T extends Request = Request>(fn: AsyncRouteHandler<T>) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req as T, res, next)).catch(next);
  };
}

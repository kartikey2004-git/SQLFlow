import type { Request, Response, NextFunction } from "express";

const asyncHandler = (
  requestHandlerfn: (
    req: Request,
    res: Response,
    next: NextFunction,
  ) => Promise<unknown>,
) => {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(requestHandlerfn(req, res, next)).catch((error) => {
      next(error);
    });
  };
};

export { asyncHandler };

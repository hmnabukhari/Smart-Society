import type { Request, Response, NextFunction } from 'express';
import { validationResult } from 'express-validator';

export function validateRequest(req: Request, res: Response, next: NextFunction): void {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json({
      success: false,
      message: errors.array()[0]?.msg || 'Validation failed.',
      errors: errors.array().map((e) => ({
        field: 'path' in e ? e.path : 'field',
        message: e.msg,
      })),
    });
    return;
  }
  next();
}

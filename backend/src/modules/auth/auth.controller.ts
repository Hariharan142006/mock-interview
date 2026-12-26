import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth.middleware';
import { asyncHandler } from '../../utils/asyncHandler';
import { authService } from './auth.service';

export const authController = {
  register: asyncHandler(async (req: Request, res: Response) => {
    const result = await authService.registerStudent(req.body, {
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(201).json({
      success: true,
      message: 'Registration successful',
      data: result,
    });
  }),

  login: asyncHandler(async (req: Request, res: Response) => {
    const result = await authService.login(req.body, {
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.json({
      success: true,
      message: 'Login successful',
      data: result,
    });
  }),

  refresh: asyncHandler(async (req: Request, res: Response) => {
    const rawToken =
      (req.body?.refreshToken as string | undefined) ||
      (req.cookies?.refreshToken as string | undefined) ||
      '';
    const result = await authService.refresh(rawToken);
    res.json({
      success: true,
      data: result,
    });
  }),

  logout: asyncHandler(async (req: Request, res: Response) => {
    const rawToken =
      (req.body?.refreshToken as string | undefined) ||
      (req.cookies?.refreshToken as string | undefined);
    await authService.logout(rawToken);
    res.json({
      success: true,
      message: 'Logged out successfully',
    });
  }),

  me: asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const user = await authService.me(req.user!.sub);
    res.json({
      success: true,
      data: user,
    });
  }),
};

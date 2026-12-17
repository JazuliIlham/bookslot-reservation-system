import { Router, Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { pool } from '../db/pool';
import { signToken, requireAuth, AuthenticatedRequest } from '../middleware/auth';
import { AppError, ErrorCodes } from '../utils/errors';
import { UserRole } from '../types';

const router = Router();

const registerSchema = z.object({
  email: z.string().email('Format email tidak valid'),
  password: z.string().min(8, 'Password minimal 8 karakter'),
  full_name: z.string().min(2, 'Nama lengkap minimal 2 karakter').max(150),
  phone_number: z.string().min(8, 'Nomor telepon minimal 8 digit').max(30),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

router.post('/register', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = registerSchema.parse(req.body);
    const existing = await pool.query('SELECT id FROM users WHERE email = $1', [data.email.toLowerCase()]);
    if (existing.rowCount && existing.rowCount > 0) {
      throw new AppError(409, 'EMAIL_EXISTS', 'Email sudah terdaftar');
    }

    const hash = await bcrypt.hash(data.password, 10);
    const inserted = await pool.query<{
      id: string;
      email: string;
      full_name: string;
      phone_number: string;
      role: UserRole;
    }>(
      `INSERT INTO users (email, password_hash, full_name, phone_number, role)
       VALUES ($1, $2, $3, $4, 'CUSTOMER')
       RETURNING id, email, full_name, phone_number, role`,
      [data.email.toLowerCase(), hash, data.full_name, data.phone_number]
    );

    const user = inserted.rows[0];
    const token = signToken({
      userId: user.id,
      email: user.email,
      role: user.role,
      fullName: user.full_name,
    });

    res.status(201).json({ token, user });
  } catch (err) {
    next(err);
  }
});

router.post('/login', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = loginSchema.parse(req.body);
    const result = await pool.query<{
      id: string;
      email: string;
      password_hash: string;
      full_name: string;
      phone_number: string;
      role: UserRole;
    }>(
      'SELECT id, email, password_hash, full_name, phone_number, role FROM users WHERE email = $1',
      [data.email.toLowerCase()]
    );

    const user = result.rows[0];
    if (!user) {
      throw new AppError(401, ErrorCodes.UNAUTHORIZED, 'Email atau password salah');
    }

    const valid = await bcrypt.compare(data.password, user.password_hash);
    if (!valid) {
      throw new AppError(401, ErrorCodes.UNAUTHORIZED, 'Email atau password salah');
    }

    const token = signToken({
      userId: user.id,
      email: user.email,
      role: user.role,
      fullName: user.full_name,
    });

    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        full_name: user.full_name,
        phone_number: user.phone_number,
        role: user.role,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const result = await pool.query(
      'SELECT id, email, full_name, phone_number, role, created_at FROM users WHERE id = $1',
      [req.user!.userId]
    );
    if (result.rowCount === 0) {
      throw new AppError(404, ErrorCodes.UNAUTHORIZED, 'Pengguna tidak ditemukan');
    }
    res.json({ user: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

export default router;

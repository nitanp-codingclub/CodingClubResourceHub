import { Router, Request, Response } from 'express';
import prisma from '../../../frontend/src/lib/prisma';

const router = Router();

// POST /api/users/upsert
// Called by the frontend after a successful Google OAuth login
router.post('/upsert', async (req: Request, res: Response) => {
  const { email, name, avatar_url, access_token, oauth_provider, roll_number } = req.body;

  if (!email || !name) {
    res.status(400).json({ error: 'email and name are required' });
    return;
  }

  try {
    const user = await prisma.users.upsert({
      where: { email },
      update: {
        access_token: access_token ?? null,
        avatar_url: avatar_url ?? null,
        roll_number: roll_number ?? null,
        name,
      },
      create: {
        email,
        name,
        oauth_provider: oauth_provider ?? 'google',
        access_token: access_token ?? null,
        avatar_url: avatar_url ?? null,
        roll_number: roll_number ?? null,
      },
    });

    res.status(200).json({ success: true, user_id: user.user_id });
  } catch (error) {
    console.error('Failed to upsert user:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;

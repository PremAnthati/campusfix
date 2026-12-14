import { Router } from 'express';
import { Account, normalizeEmail, validPassword, verifyPassword } from './accounts.js';
import { loginLimit } from './login-limits.js';
import { sessionCookies } from './sessions.js';

function accountData(account) {
  return { email: account.email, role: account.role };
}

export function createAuth({ secure }) {
  const cookies = sessionCookies(secure);
  const routes = Router();

  function authenticate(touch) {
    return async (req, res, next) => {
      const session = await cookies.read(req, { touch });
      const account = session && await Account.findById(session.accountId).lean();
      if (!account) {
        return res.status(401).json({ message: 'Sign in to continue.' });
      }
      res.locals.account = accountData(account);
      next();
    };
  }

  routes.post('/login', (req, res, next) => {
    res.locals.loginEmail = normalizeEmail(req.body?.email);
    next();
  }, loginLimit, async (req, res) => {
    const email = res.locals.loginEmail;
    const password = req.body?.password;
    if (!email || !validPassword(password)) {
      return res.status(400).json({ message: 'Enter a valid email and password.' });
    }
    const account = await Account.findOne({ email }).select('+passwordHash').lean();
    const verified = await verifyPassword(password, account?.passwordHash);
    if (!verified || !account) {
      return res.status(401).json({ message: 'Email or password is incorrect.' });
    }
    await cookies.issue(req, res, account._id);
    res.json({ user: accountData(account) });
  });

  routes.get('/session', authenticate(false), (_req, res) => {
    res.json({ user: res.locals.account });
  });

  routes.post('/logout', async (req, res) => {
    await cookies.revoke(req);
    cookies.clear(res);
    res.sendStatus(204);
  });

  return { requireUser: authenticate(true), routes };
}

export function requireAdmin(_req, res, next) {
  if (res.locals.account.role !== 'admin') {
    return res.status(403).json({ message: 'Only administrators can delete requests.' });
  }
  next();
}

export function sameOrigin(publicOrigin) {
  return (req, res, next) => {
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      const origin = req.get('origin');
      const expected = publicOrigin || `${req.protocol}://${req.get('host')}`;
      if (req.get('sec-fetch-site') === 'cross-site' || (origin && origin !== expected)) {
        return res.status(403).json({ message: 'This request must come from CampusFix.' });
      }
    }
    next();
  };
}

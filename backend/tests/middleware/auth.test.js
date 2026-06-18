const { authenticate, requireRole, JWT_SECRET } = require('../../middleware/auth');
const jwt = require('jsonwebtoken');

describe('Auth Middleware', () => {
  describe('authenticate', () => {
    it('should return 401 when no token is provided', () => {
      const req = { headers: {} };
      const res = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      };
      const next = jest.fn();

      authenticate(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith({ error: '未提供认证令牌' });
      expect(next).not.toHaveBeenCalled();
    });

    it('should return 401 when invalid token is provided', () => {
      const req = { headers: { authorization: 'Bearer invalid.token.here' } };
      const res = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      };
      const next = jest.fn();

      authenticate(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith({ error: '无效的认证令牌' });
      expect(next).not.toHaveBeenCalled();
    });

    it('should call next() when valid token is provided', () => {
      const payload = { id: 1, username: 'admin', role: 'admin', name: '管理员' };
      const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '24h' });
      const req = { headers: { authorization: `Bearer ${token}` } };
      const res = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      };
      const next = jest.fn();

      authenticate(req, res, next);

      expect(next).toHaveBeenCalled();
      expect(req.user).toBeDefined();
      expect(req.user.username).toBe('admin');
      expect(req.user.role).toBe('admin');
    });
  });

  describe('requireRole', () => {
    it('should return 401 when no user is set on request', () => {
      const req = {};
      const res = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      };
      const next = jest.fn();

      const middleware = requireRole('admin');
      middleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith({ error: '未认证' });
      expect(next).not.toHaveBeenCalled();
    });

    it('should return 403 when user lacks required role', () => {
      const req = { user: { id: 2, username: 'guide', role: 'guide' } };
      const res = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      };
      const next = jest.fn();

      const middleware = requireRole('admin');
      middleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.json).toHaveBeenCalledWith({ error: '权限不足' });
      expect(next).not.toHaveBeenCalled();
    });

    it('should call next() when user has required role', () => {
      const req = { user: { id: 1, username: 'admin', role: 'admin' } };
      const res = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      };
      const next = jest.fn();

      const middleware = requireRole('admin');
      middleware(req, res, next);

      expect(next).toHaveBeenCalled();
    });

    it('should support multiple roles and call next() when user has one of them', () => {
      const req = { user: { id: 2, username: 'guide', role: 'guide' } };
      const res = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      };
      const next = jest.fn();

      const middleware = requireRole('guide', 'admin');
      middleware(req, res, next);

      expect(next).toHaveBeenCalled();
    });

    it('should return 403 when user role is not in the allowed list', () => {
      const req = { user: { id: 3, username: 'repair', role: 'repair' } };
      const res = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      };
      const next = jest.fn();

      const middleware = requireRole('guide', 'admin');
      middleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.json).toHaveBeenCalledWith({ error: '权限不足' });
      expect(next).not.toHaveBeenCalled();
    });
  });
});

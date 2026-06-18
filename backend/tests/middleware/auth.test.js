const { authenticate, requireRole, JWT_SECRET } = require('../../middleware/auth');
const jwt = require('jsonwebtoken');

describe('Auth Middleware', () => {
  let mockReq;
  let mockRes;
  let nextFunction;

  beforeEach(() => {
    mockReq = {
      headers: {}
    };
    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis()
    };
    nextFunction = jest.fn();
  });

  describe('JWT_SECRET', () => {
    it('should have a default JWT secret', () => {
      expect(JWT_SECRET).toBeDefined();
      expect(typeof JWT_SECRET).toBe('string');
      expect(JWT_SECRET.length).toBeGreaterThan(0);
    });
  });

  describe('authenticate middleware', () => {
    it('should return 401 if no token provided', () => {
      authenticate(mockReq, mockRes, nextFunction);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith({ error: '未提供认证令牌' });
      expect(nextFunction).not.toHaveBeenCalled();
    });

    it('should return 401 if token is invalid', () => {
      mockReq.headers.authorization = 'Bearer invalid-token';

      authenticate(mockReq, mockRes, nextFunction);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith({ error: '无效的认证令牌' });
      expect(nextFunction).not.toHaveBeenCalled();
    });

    it('should return 401 if token is malformed', () => {
      mockReq.headers.authorization = 'InvalidFormat';

      authenticate(mockReq, mockRes, nextFunction);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(nextFunction).not.toHaveBeenCalled();
    });

    it('should call next and set req.user if token is valid', () => {
      const payload = { id: 1, username: 'testuser', role: 'admin', name: 'Test User' };
      const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '1h' });
      mockReq.headers.authorization = `Bearer ${token}`;

      authenticate(mockReq, mockRes, nextFunction);

      expect(nextFunction).toHaveBeenCalled();
      expect(mockReq.user).toBeDefined();
      expect(mockReq.user.id).toBe(payload.id);
      expect(mockReq.user.username).toBe(payload.username);
      expect(mockReq.user.role).toBe(payload.role);
      expect(mockReq.user.name).toBe(payload.name);
    });

    it('should handle Bearer prefix case-insensitively', () => {
      const payload = { id: 2, username: 'guide', role: 'guide', name: 'Guide User' };
      const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '1h' });
      mockReq.headers.authorization = `bearer ${token}`;

      authenticate(mockReq, mockRes, nextFunction);

      expect(nextFunction).toHaveBeenCalled();
      expect(mockReq.user.id).toBe(payload.id);
    });

    it('should return 401 for expired token', () => {
      const payload = { id: 1, username: 'testuser', role: 'admin' };
      const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '-1s' });
      mockReq.headers.authorization = `Bearer ${token}`;

      authenticate(mockReq, mockRes, nextFunction);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(nextFunction).not.toHaveBeenCalled();
    });
  });

  describe('requireRole middleware', () => {
    it('should return 401 if user is not authenticated', () => {
      mockReq.user = null;
      const middleware = requireRole('admin');

      middleware(mockReq, mockRes, nextFunction);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith({ error: '未认证' });
      expect(nextFunction).not.toHaveBeenCalled();
    });

    it('should return 403 if user role is not in allowed roles', () => {
      mockReq.user = { id: 1, role: 'guide' };
      const middleware = requireRole('admin');

      middleware(mockReq, mockRes, nextFunction);

      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(mockRes.json).toHaveBeenCalledWith({ error: '权限不足' });
      expect(nextFunction).not.toHaveBeenCalled();
    });

    it('should call next if user role is in allowed roles', () => {
      mockReq.user = { id: 1, role: 'admin' };
      const middleware = requireRole('admin');

      middleware(mockReq, mockRes, nextFunction);

      expect(nextFunction).toHaveBeenCalled();
    });

    it('should support multiple allowed roles', () => {
      mockReq.user = { id: 1, role: 'guide' };
      const middleware = requireRole('admin', 'guide');

      middleware(mockReq, mockRes, nextFunction);

      expect(nextFunction).toHaveBeenCalled();
    });

    it('should support three roles', () => {
      mockReq.user = { id: 1, role: 'repair' };
      const middleware = requireRole('admin', 'guide', 'repair');

      middleware(mockReq, mockRes, nextFunction);

      expect(nextFunction).toHaveBeenCalled();
    });

    it('should return 403 for repair user when only admin is allowed', () => {
      mockReq.user = { id: 1, role: 'repair' };
      const middleware = requireRole('admin');

      middleware(mockReq, mockRes, nextFunction);

      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(nextFunction).not.toHaveBeenCalled();
    });
  });

  describe('authenticate and requireRole combined', () => {
    it('should work together for authenticated user with correct role', () => {
      const payload = { id: 1, username: 'admin', role: 'admin', name: 'Admin' };
      const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '1h' });
      mockReq.headers.authorization = `Bearer ${token}`;

      authenticate(mockReq, mockRes, () => {
        const requireAdmin = requireRole('admin');
        requireAdmin(mockReq, mockRes, nextFunction);
      });

      expect(nextFunction).toHaveBeenCalled();
    });

    it('should block authenticated user without required role', () => {
      const payload = { id: 1, username: 'guide', role: 'guide', name: 'Guide' };
      const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '1h' });
      mockReq.headers.authorization = `Bearer ${token}`;

      authenticate(mockReq, mockRes, () => {
        const requireAdmin = requireRole('admin');
        requireAdmin(mockReq, mockRes, nextFunction);
      });

      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(nextFunction).not.toHaveBeenCalled();
    });
  });
});

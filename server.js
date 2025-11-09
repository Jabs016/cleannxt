// Load environment variables
require('dotenv').config();

const express = require('express');
const mongoose = require('mongoose');
const session = require('express-session');
const path = require('path');
const User = require('./models/User');
const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const FacebookStrategy = require('passport-facebook').Strategy;
const Service = require('./models/Service');
const Promo = require('./models/Promo');
const Booking = require('./models/Booking');
const Notification = require('./models/Notification');

const app = express();
const PORT = process.env.PORT || 3000;

// MongoDB Connection
mongoose.connect(process.env.MONGODB_URI, { dbName: process.env.MONGODB_DBNAME || 'carwash' })
.then(() => console.log('MongoDB Connected Successfully'))
.catch(err => console.error('MongoDB Connection Error:', err));

// Middleware
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
// Prevent back navigation to protected pages after logout by disabling caching
app.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  res.set('Pragma', 'no-cache');
  res.set('Expires', '0');
  next();
});

// Trust proxy in production so secure cookies work behind Render/Railway proxies
if ((process.env.NODE_ENV || '').toLowerCase() === 'production') {
  app.set('trust proxy', 1);
}

// Session middleware
app.use(session({
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: (process.env.NODE_ENV || '').toLowerCase() === 'production',
    sameSite: 'lax'
  }
}));

// Passport initialization (after session)
app.use(passport.initialize());
app.use(passport.session());

passport.serializeUser((user, done) => {
  done(null, user._id);
});

passport.deserializeUser(async (id, done) => {
  try {
    const user = await User.findById(id).select('-password');
    done(null, user);
  } catch (e) {
    done(e);
  }
});

// OAuth Strategies
const googleEnabled = !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
const facebookEnabled = !!(process.env.FACEBOOK_APP_ID && process.env.FACEBOOK_APP_SECRET);

// Expose flags to views
app.use((req, res, next) => {
  res.locals.googleEnabled = googleEnabled;
  res.locals.facebookEnabled = facebookEnabled;
  next();
});

if (googleEnabled) {
  passport.use(new GoogleStrategy({
    clientID: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    callbackURL: process.env.GOOGLE_CALLBACK_URL || '/auth/google/callback'
  }, async (accessToken, refreshToken, profile, done) => {
    try {
      const email = (profile.emails && profile.emails[0] && profile.emails[0].value) ? profile.emails[0].value.toLowerCase() : undefined;
      const firstName = profile.name?.givenName || profile.displayName?.split(' ')[0] || 'Google';
      const lastName = profile.name?.familyName || profile.displayName?.split(' ').slice(1).join(' ') || 'User';
      let user = await User.findOne({ $or: [ { googleId: profile.id }, email ? { email } : {} ] });
      if (!user) {
        user = await User.create({
          firstName,
          lastName,
          email: email || `${profile.id}@google.local`,
          googleId: profile.id,
          role: 'customer'
        });
      } else if (!user.googleId) {
        user.googleId = profile.id;
        await user.save();
      }
      return done(null, user);
    } catch (e) {
      return done(e);
    }
  }));
}

if (facebookEnabled) {
  passport.use(new FacebookStrategy({
    clientID: process.env.FACEBOOK_APP_ID,
    clientSecret: process.env.FACEBOOK_APP_SECRET,
    callbackURL: process.env.FACEBOOK_CALLBACK_URL || '/auth/facebook/callback',
    profileFields: ['id', 'emails', 'name', 'displayName']
  }, async (accessToken, refreshToken, profile, done) => {
    try {
      const email = (profile.emails && profile.emails[0] && profile.emails[0].value) ? profile.emails[0].value.toLowerCase() : undefined;
      const firstName = profile.name?.givenName || profile.displayName?.split(' ')[0] || 'Facebook';
      const lastName = profile.name?.familyName || profile.displayName?.split(' ').slice(1).join(' ') || 'User';
      let user = await User.findOne({ $or: [ { facebookId: profile.id }, email ? { email } : {} ] });
      if (!user) {
        user = await User.create({
          firstName,
          lastName,
          email: email || `${profile.id}@facebook.local`,
          facebookId: profile.id,
          role: 'customer'
        });
      } else if (!user.facebookId) {
        user.facebookId = profile.id;
        await user.save();
      }
      return done(null, user);
    } catch (e) {
      return done(e);
    }
  }));
}

// View engine setup
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Simple auth middlewares
function requireAuth(req, res, next) {
  if (!req.session || !req.session.userId) {
    return res.redirect('/login');
  }
  next();
}

function requireRole(role) {
  return (req, res, next) => {
    if (!req.session || req.session.role !== role) {
      // If logged in but wrong role, bounce to their home
      if (req.session && req.session.role === 'admin') return res.redirect('/admin_dashboard');
      if (req.session && req.session.role === 'customer') return res.redirect('/user_home');
      return res.redirect('/login');
    }
    next();
  };
}

// Helper: require admin
const requireAdmin = requireRole('admin');
// Helper: require customer
const requireCustomer = requireRole('customer');

// Seed default admin (once per server start if missing)
async function seedAdmin() {
  try {
    const adminEmail = 'admin@carwash.com';
    const exists = await User.findOne({ email: adminEmail });
    if (!exists) {
      await User.create({
        firstName: 'Admin',
        lastName: 'User',
        email: adminEmail,
        password: 'admin123', // NOTE: plain for demo only
        role: 'admin'
      });
      console.log('Seeded default admin: admin@carwash.com / admin123');
    }
  } catch (e) {
    console.error('Admin seeding failed:', e.message);
  }
}
seedAdmin();

// Routes
app.get('/', (req, res) => {
  res.redirect('/login');
});

// Health check endpoint for platform probes
app.get('/health', (req, res) => {
  const state = mongoose.connection.readyState; // 0=disconnected,1=connected,2=connecting,3=disconnecting
  res.status(200).json({
    status: 'ok',
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
    db: ['disconnected','connected','connecting','disconnecting'][state] || String(state)
  });
});

app.get('/login', (req, res) => {
  res.render('login');
});

app.get('/signup', (req, res) => {
  res.render('signup');
});

// Auth routes
app.post('/signup', async (req, res) => {
  try {
    const { firstName, lastName, email, phone, password } = req.body;
    if (!firstName || !lastName || !email || !password) {
      return res.status(400).send('Missing required fields');
    }
    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      return res.status(409).send('Email already registered');
    }
    const user = await User.create({ firstName, lastName, email, phone, password, role: 'customer' });
    // auto-login optional; for now redirect to login
    return res.redirect('/login');
  } catch (err) {
    console.error('Signup error:', err);
    return res.status(500).send('Signup failed');
  }
});

app.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email: (email || '').toLowerCase() });
    if (!user || user.password !== password) {
      return res.status(401).send('Invalid email or password');
    }
    // Save session
    req.session.userId = user._id;
    req.session.role = user.role;
    // Redirect by role
    if (user.role === 'admin') {
      return res.redirect('/admin_dashboard');
    }
    return res.redirect('/user_home');
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).send('Login failed');
  }
});

// Logout
app.get('/logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/login');
  });
});

// =========================
// OAuth Routes
// =========================
// Google
if (googleEnabled) {
  app.get('/auth/google', passport.authenticate('google', { scope: ['profile', 'email'] }));
  app.get('/auth/google/callback', passport.authenticate('google', { failureRedirect: '/login' }), (req, res) => {
    // Bridge passport user -> our session scheme
    if (req.user) {
      req.session.userId = req.user._id;
      req.session.role = req.user.role;
    }
    if (req.session.role === 'admin') return res.redirect('/admin_dashboard');
    return res.redirect('/user_home');
  });
} else {
  app.get('/auth/google', (req, res) => res.redirect('/login'));
  app.get('/auth/google/callback', (req, res) => res.redirect('/login'));
}

// Facebook
if (facebookEnabled) {
  app.get('/auth/facebook', passport.authenticate('facebook', { scope: ['email'] }));
  app.get('/auth/facebook/callback', passport.authenticate('facebook', { failureRedirect: '/login' }), (req, res) => {
    if (req.user) {
      req.session.userId = req.user._id;
      req.session.role = req.user.role;
    }
    if (req.session.role === 'admin') return res.redirect('/admin_dashboard');
    return res.redirect('/user_home');
  });
} else {
  app.get('/auth/facebook', (req, res) => res.redirect('/login'));
  app.get('/auth/facebook/callback', (req, res) => res.redirect('/login'));
}

// User routes
app.get('/user_home', requireAuth, requireRole('customer'), (req, res) => {
  res.render('user_home');
});

app.get('/user_booking', requireAuth, requireRole('customer'), (req, res) => {
  res.render('user_booking');
});

app.get('/user_reservation_history', requireAuth, requireRole('customer'), (req, res) => {
  res.render('user_reservation_history');
});

app.get('/user_profile', requireAuth, requireRole('customer'), (req, res) => {
  res.render('user_profile');
});

// Admin routes
app.get('/admin_dashboard', requireAuth, requireRole('admin'), (req, res) => {
  res.render('admin_dashboard');
});

app.get('/admin_customer_list', requireAuth, requireRole('admin'), (req, res) => {
  res.render('admin_customer_list');
});

app.get('/admin_reservation_list', requireAuth, requireRole('admin'), (req, res) => {
  res.render('admin_reservation_list');
});

app.get('/admin_edit_services', requireAuth, requireRole('admin'), (req, res) => {
  res.render('admin_edit_services');
});

app.get('/admin_analytics', requireAuth, requireRole('admin'), (req, res) => {
  res.render('admin_analytics');
});

app.get('/admin_promos', requireAuth, requireRole('admin'), (req, res) => {
  res.render('admin_promos');
});

app.get('/admin_profile', requireAuth, requireRole('admin'), (req, res) => {
  res.render('admin_profile');
});

// =========================
// API: Services
// =========================
// List services (customers see only active)
app.get('/api/services', requireAuth, async (req, res) => {
  try {
    const isAdmin = req.session.role === 'admin';
    const query = isAdmin ? {} : { status: 'active' };
    const services = await Service.find(query).sort({ createdAt: -1 });
    res.json(services);
  } catch (e) {
    console.error('GET /api/services error:', e);
    res.status(500).json({ error: 'Failed to fetch services' });
  }
});

// Create service (admin)
app.post('/api/services', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { name, price, durationMinutes, image, features, status } = req.body;
    const created = await Service.create({ name, price, durationMinutes, image, features, status });
    // Broadcast a notification to customers about the new service
    try {
      await Notification.create({
        audience: 'customers',
        type: 'service',
        title: 'New Service Added',
        message: `${created.name} is now available. Check it out!`,
        icon: 'concierge-bell'
      });
    } catch (_) {}
    res.status(201).json(created);
  } catch (e) {
    console.error('POST /api/services error:', e);
    res.status(400).json({ error: 'Failed to create service' });
  }
});

// Update service (admin)
app.put('/api/services/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { name, price, durationMinutes, image, features, status } = req.body;
    const updated = await Service.findByIdAndUpdate(
      id,
      { name, price, durationMinutes, image, features, status },
      { new: true }
    );
    if (!updated) return res.status(404).json({ error: 'Service not found' });
    // Notify customers when a service is updated or its status changes
    try {
      await Notification.create({
        audience: 'customers',
        type: 'service',
        title: 'Service Updated',
        message: `${updated.name} has been updated${status ? ` (status: ${status})` : ''}.`,
        icon: 'wrench'
      });
    } catch (_) {}
    res.json(updated);
  } catch (e) {
    console.error('PUT /api/services/:id error:', e);
    res.status(400).json({ error: 'Failed to update service' });
  }
});

// Delete service (admin)
app.delete('/api/services/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await Service.findByIdAndDelete(id);
    if (!deleted) return res.status(404).json({ error: 'Service not found' });
    res.json({ success: true });
  } catch (e) {
    console.error('DELETE /api/services/:id error:', e);
    res.status(400).json({ error: 'Failed to delete service' });
  }
});

// =========================
// API: Users & Profile
// =========================
// Current user profile (admin or customer)
app.get('/api/me', requireAuth, async (req, res) => {
  try {
    const user = await User.findById(req.session.userId).select('-password');
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json(user);
  } catch (e) {
    console.error('GET /api/me error:', e);
    res.status(500).json({ error: 'Failed to fetch profile' });
  }
});

// Update current user's profile (limited fields)
app.patch('/api/me', requireAuth, async (req, res) => {
  try {
    const allowed = ['firstName','lastName','phone','vehicle','make','model','plate'];
    const update = {};
    for (const k of allowed) {
      if (Object.prototype.hasOwnProperty.call(req.body, k)) update[k] = req.body[k];
    }
    const user = await User.findByIdAndUpdate(req.session.userId, update, { new: true }).select('-password');
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json(user);
  } catch (e) {
    console.error('PATCH /api/me error:', e);
    res.status(400).json({ error: 'Failed to update profile' });
  }
});

// List users (admin only). Optionally filter by role via ?role=customer
app.get('/api/users', requireAuth, requireAdmin, async (req, res) => {
  try {
    const role = req.query.role;
    const includeArchived = req.query.includeArchived === 'true';
    const query = role ? { role } : {};
    if (!includeArchived) query.archived = { $ne: true };
    const users = await User.find(query).select('-password').sort({ createdAt: -1 });
    res.json(users);
  } catch (e) {
    console.error('GET /api/users error:', e);
    res.status(500).json({ error: 'Failed to fetch users' });
  }
});

// Archive a user (admin only)
app.patch('/api/users/:id/archive', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const updated = await User.findByIdAndUpdate(id, { archived: true }, { new: true }).select('-password');
    if (!updated) return res.status(404).json({ error: 'User not found' });
    res.json({ success: true, user: updated });
  } catch (e) {
    console.error('PATCH /api/users/:id/archive error:', e);
    res.status(400).json({ error: 'Failed to archive user' });
  }
});

// =========================
// API: Promos
// =========================
// List promos (admin view)
app.get('/api/promos', requireAuth, requireAdmin, async (req, res) => {
  try {
    const promos = await Promo.find({}).sort({ createdAt: -1 });
    res.json(promos);
  } catch (e) {
    console.error('GET /api/promos error:', e);
    res.status(500).json({ error: 'Failed to fetch promos' });
  }
});

// Customer: list active promos
app.get('/api/promos/active', requireAuth, requireCustomer, async (req, res) => {
  try {
    const now = new Date();
    const promos = await Promo.find({
      status: 'active',
      startDate: { $lte: now },
      endDate: { $gte: now },
      $expr: { $lt: ['$currentUsage', '$maxUsage'] }
    }).sort({ createdAt: -1 }).select('code description discountType discountValue endDate');
    res.json(promos);
  } catch (e) {
    console.error('GET /api/promos/active error:', e);
    res.status(500).json({ error: 'Failed to fetch active promos' });
  }
});

// Create promo (admin)
app.post('/api/promos', requireAuth, requireAdmin, async (req, res) => {
  try {
    const created = await Promo.create(req.body);
    // Notify customers if a new promo is active
    try {
      if (created.status === 'active') {
        await Notification.create({
          audience: 'customers',
          type: 'promo',
          title: 'New Promotion Activated',
          message: `${created.code}: ${created.description}`,
          icon: 'tags'
        });
      }
    } catch (_) {}
    res.status(201).json(created);
  } catch (e) {
    console.error('POST /api/promos error:', e);
    res.status(400).json({ error: 'Failed to create promo' });
  }
});

// Update promo (admin)
app.put('/api/promos/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const existing = await Promo.findById(id);
    const updated = await Promo.findByIdAndUpdate(id, req.body, { new: true });
    if (!updated) return res.status(404).json({ error: 'Promo not found' });
    // If status changed, notify customers
    try {
      if (existing && existing.status !== updated.status) {
        const activated = updated.status === 'active';
        await Notification.create({
          audience: 'customers',
          type: 'promo',
          title: activated ? 'Promotion Activated' : 'Promotion Deactivated',
          message: `${updated.code}: ${updated.description}`,
          icon: activated ? 'bullhorn' : 'bell-slash'
        });
      }
    } catch (_) {}
    res.json(updated);
  } catch (e) {
    console.error('PUT /api/promos/:id error:', e);
    res.status(400).json({ error: 'Failed to update promo' });
  }
});

// Delete promo (admin)
app.delete('/api/promos/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await Promo.findByIdAndDelete(id);
    if (!deleted) return res.status(404).json({ error: 'Promo not found' });
    res.json({ success: true });
  } catch (e) {
    console.error('DELETE /api/promos/:id error:', e);
    res.status(400).json({ error: 'Failed to delete promo' });
  }
});

// Customer: apply promo code and compute discount for a service
app.post('/api/promos/apply', requireAuth, requireCustomer, async (req, res) => {
  try {
    const { code, serviceId } = req.body;
    if (!code || !serviceId) return res.status(400).json({ error: 'Missing code or service' });
    const promo = await Promo.findOne({ code: String(code).toUpperCase().trim() });
    if (!promo) return res.status(404).json({ error: 'Promo not found' });
    const now = new Date();
    if (promo.status !== 'active') return res.status(400).json({ error: 'Promo is not active' });
    if (now < promo.startDate || now > promo.endDate) return res.status(400).json({ error: 'Promo not valid today' });
    if (promo.currentUsage >= promo.maxUsage) return res.status(400).json({ error: 'Promo has reached its usage limit' });
    const service = await Service.findById(serviceId);
    if (!service) return res.status(404).json({ error: 'Service not found' });
    const basePrice = Number(service.price || 0);
    let discountAmount = 0;
    if (promo.discountType === 'percentage') {
      discountAmount = Math.round(basePrice * (promo.discountValue / 100) * 100) / 100;
    } else if (promo.discountType === 'fixed') {
      discountAmount = Math.min(basePrice, promo.discountValue);
    }
    const finalPrice = Math.max(0, Math.round((basePrice - discountAmount) * 100) / 100);
    res.json({ ok: true, code: promo.code, discountType: promo.discountType, discountValue: promo.discountValue, discountAmount, basePrice, finalPrice, description: promo.description || '' });
  } catch (e) {
    console.error('POST /api/promos/apply error:', e);
    res.status(400).json({ error: 'Failed to apply promo' });
  }
});

// =========================
// API: Bookings
// =========================
// Create booking (customer)
app.post('/api/bookings', requireAuth, requireCustomer, async (req, res) => {
  try {
    const { serviceId, vehicleType, date, time, notes, promoCode } = req.body;
    const service = await Service.findById(serviceId);
    if (!service) return res.status(404).json({ error: 'Service not found' });
    const scheduledAt = new Date(`${date}T${time}:00`);
    const booking = await Booking.create({
      customer: req.session.userId,
      service: service._id,
      serviceSnapshot: {
        name: service.name,
        price: service.price,
        durationMinutes: service.durationMinutes,
      },
      vehicleType: vehicleType || '',
      scheduledAt,
      status: 'pending',
      price: service.price,
      notes: notes || ''
    });
    // Apply promo code if provided and valid
    if (promoCode) {
      const promo = await Promo.findOne({ code: String(promoCode).toUpperCase().trim() });
      const now = new Date();
      if (promo && promo.status === 'active' && now >= promo.startDate && now <= promo.endDate && promo.currentUsage < promo.maxUsage) {
        const basePrice = Number(service.price || 0);
        let discountAmount = 0;
        if (promo.discountType === 'percentage') {
          discountAmount = Math.round(basePrice * (promo.discountValue / 100) * 100) / 100;
        } else if (promo.discountType === 'fixed') {
          discountAmount = Math.min(basePrice, promo.discountValue);
        }
        const finalPrice = Math.max(0, Math.round((basePrice - discountAmount) * 100) / 100);
        booking.price = finalPrice;
        booking.promoSnapshot = {
          code: promo.code,
          discountType: promo.discountType,
          discountValue: promo.discountValue,
          discountAmount
        };
        await booking.save();
        try { await Promo.updateOne({ _id: promo._id }, { $inc: { currentUsage: 1 } }); } catch (_) {}
      }
    }
    res.status(201).json(booking);
  } catch (e) {
    console.error('POST /api/bookings error:', e);
    res.status(400).json({ error: 'Failed to create booking' });
  }
});

// Customer: my bookings
app.get('/api/bookings/my', requireAuth, requireCustomer, async (req, res) => {
  try {
    const items = await Booking.find({ customer: req.session.userId })
      .sort({ scheduledAt: -1 });
    res.json(items);
  } catch (e) {
    console.error('GET /api/bookings/my error:', e);
    res.status(500).json({ error: 'Failed to fetch my bookings' });
  }
});

// =========================
// API: Notifications & Profile Extras
// =========================
// List my notifications
app.get('/api/notifications/my', requireAuth, async (req, res) => {
  try {
    const role = req.session.role;
    const userId = req.session.userId;
    const or = [{ audience: 'user', recipient: userId }];
    if (role === 'customer') or.push({ audience: 'customers' });
    if (role === 'admin') or.push({ audience: 'admins' });
    const items = await Notification.find({ $or: or }).sort({ createdAt: -1 }).limit(100);
    res.json(items);
  } catch (e) {
    console.error('GET /api/notifications/my error:', e);
    res.status(500).json({ error: 'Failed to fetch notifications' });
  }
});

// Mark notification as read
app.patch('/api/notifications/:id/read', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const updated = await Notification.findOneAndUpdate(
      { _id: id },
      { status: 'read' },
      { new: true }
    );
    if (!updated) return res.status(404).json({ error: 'Notification not found' });
    res.json(updated);
  } catch (e) {
    console.error('PATCH /api/notifications/:id/read error:', e);
    res.status(400).json({ error: 'Failed to update notification' });
  }
});

// Update my avatar
app.post('/api/me/avatar', requireAuth, async (req, res) => {
  try {
    const { dataUrl } = req.body;
    if (!dataUrl || typeof dataUrl !== 'string') return res.status(400).json({ error: 'Invalid avatar data' });
    // If dataUrl is a data URI, ensure it's PNG or JPEG only
    if (dataUrl.startsWith('data:')) {
      const ok = /^data:image\/(png|jpeg);base64,/i.test(dataUrl);
      if (!ok) return res.status(415).json({ error: 'Only PNG or JPEG images are allowed' });
    }
    const user = await User.findByIdAndUpdate(req.session.userId, { avatar: dataUrl }, { new: true }).select('-password');
    res.json(user);
  } catch (e) {
    console.error('POST /api/me/avatar error:', e);
    res.status(400).json({ error: 'Failed to update avatar' });
  }
});

// Change my password
app.post('/api/me/password', requireAuth, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!newPassword || newPassword.length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters' });
    }
    const user = await User.findById(req.session.userId);
    if (!user) return res.status(404).json({ error: 'User not found' });
    // Plain-text comparison (demo). In production, use hashing (bcrypt).
    if (user.password !== currentPassword) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }
    user.password = newPassword;
    await user.save();
    res.json({ success: true });
  } catch (e) {
    console.error('POST /api/me/password error:', e);
    res.status(400).json({ error: 'Failed to change password' });
  }
});

// Mark all my notifications as read
app.patch('/api/notifications/mark-all-read', requireAuth, async (req, res) => {
  try {
    const role = req.session.role;
    const userId = req.session.userId;
    const or = [{ audience: 'user', recipient: userId }];
    if (role === 'customer') or.push({ audience: 'customers' });
    if (role === 'admin') or.push({ audience: 'admins' });
    await Notification.updateMany({ $or: or, status: { $ne: 'read' } }, { $set: { status: 'read' } });
    res.json({ success: true });
  } catch (e) {
    console.error('PATCH /api/notifications/mark-all-read error:', e);
    res.status(400).json({ error: 'Failed to update notifications' });
  }
});

// =========================
// API: Admin Summary & Analytics
// =========================
// Simple summary counts and revenue
app.get('/api/admin/summary', requireAuth, requireAdmin, async (req, res) => {
  try {
    const [totalUsers, totalBookings, pendingBookings, completedBookings, paidAgg] = await Promise.all([
      User.countDocuments({ role: 'customer' }),
      Booking.countDocuments({}),
      Booking.countDocuments({ status: 'pending' }),
      Booking.countDocuments({ status: 'completed' }),
      Booking.aggregate([
        { $match: { 'payment.status': 'paid' } },
        { $group: { _id: null, total: { $sum: '$payment.amount' } } }
      ])
    ]);
    const totalRevenue = (paidAgg[0]?.total) || 0;
    res.json({ totalUsers, totalBookings, pendingBookings, completedBookings, totalRevenue });
  } catch (e) {
    console.error('GET /api/admin/summary error:', e);
    res.status(500).json({ error: 'Failed to fetch summary' });
  }
});

// Basic analytics: bookings per week (last 4 weeks) and revenue per service
app.get('/api/admin/analytics', requireAuth, requireAdmin, async (req, res) => {
  try {
    const now = new Date();
    const fourWeeksAgo = new Date(now);
    fourWeeksAgo.setDate(now.getDate() - 28);

    const weekly = await Booking.aggregate([
      { $match: { scheduledAt: { $gte: fourWeeksAgo } } },
      { $group: {
          _id: { $isoWeek: '$scheduledAt' },
          revenue: { $sum: '$price' },
          count: { $sum: 1 }
        }
      },
      { $sort: { '_id': 1 } }
    ]);

    const byService = await Booking.aggregate([
      { $group: {
          _id: '$serviceSnapshot.name',
          bookings: { $sum: 1 },
          revenue: { $sum: '$price' }
        }
      },
      { $sort: { bookings: -1 } }
    ]);

    res.json({ weekly, byService });
  } catch (e) {
    console.error('GET /api/admin/analytics error:', e);
    res.status(500).json({ error: 'Failed to fetch analytics' });
  }
});

// Admin: recent activity (aggregate from bookings/services/promos)
app.get('/api/admin/activity', requireAuth, requireAdmin, async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit || '15', 10), 50);

    const [recentBookings, recentServices, recentPromos] = await Promise.all([
      Booking.find({}).populate('customer', 'firstName lastName email').sort({ updatedAt: -1 }).limit(limit),
      Service.find({}).sort({ createdAt: -1 }).limit(limit),
      Promo.find({}).sort({ createdAt: -1 }).limit(limit)
    ]);

    // Map bookings to activity entries
    const bookingActivities = recentBookings.map(b => {
      const customerName = b.customer ? `${b.customer.firstName || ''} ${b.customer.lastName || ''}`.trim() : 'Unknown Customer';
      let title = 'Booking Updated';
      let description = `${customerName} • ${b.serviceSnapshot?.name || 'Service'} • ${new Date(b.scheduledAt).toLocaleString()}`;
      let icon = 'calendar-check';
      let type = 'booking';
      // If payment paid
      if (b.payment && b.payment.status === 'paid') {
        title = 'Payment Recorded';
        description = `${customerName} • ₱${(b.payment.amount || b.price || 0).toFixed(2)} via ${b.payment.method || 'cash'}`;
        icon = 'receipt';
        type = 'payment';
      } else if (b.status) {
        title = `Status: ${b.status.charAt(0).toUpperCase() + b.status.slice(1)}`;
        icon = b.status === 'completed' ? 'check-circle' : (b.status === 'canceled' ? 'ban' : 'hourglass-half');
        type = 'status';
      }
      return {
        type,
        title,
        description,
        time: (b.updatedAt || b.createdAt),
        icon
      };
    });

    // Services created
    const serviceActivities = recentServices.map(s => ({
      type: 'service',
      title: 'New Service Added',
      description: `${s.name} • ₱${(s.price || 0).toFixed(2)} • ${s.durationMinutes || 0} mins`,
      time: s.createdAt,
      icon: 'concierge-bell'
    }));

    // Promos created
    const promoActivities = recentPromos.map(p => ({
      type: 'promo',
      title: 'Promotion Created',
      description: `${p.code || 'PROMO'} • ${p.description || ''}`.trim(),
      time: p.createdAt,
      icon: 'tags'
    }));

    const merged = [...bookingActivities, ...serviceActivities, ...promoActivities]
      .sort((a, b) => new Date(b.time) - new Date(a.time))
      .slice(0, limit);

    res.json(merged);
  } catch (e) {
    console.error('GET /api/admin/activity error:', e);
    res.status(500).json({ error: 'Failed to fetch activity' });
  }
});

// Admin: all bookings
app.get('/api/bookings', requireAuth, requireAdmin, async (req, res) => {
  try {
    const items = await Booking.find({})
      .populate('customer', 'firstName lastName email')
      .populate('service', 'name')
      .sort({ scheduledAt: -1 });
    res.json(items);
  } catch (e) {
    console.error('GET /api/bookings error:', e);
    res.status(500).json({ error: 'Failed to fetch bookings' });
  }
});

// Admin: update status
app.patch('/api/bookings/:id/status', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const updated = await Booking.findByIdAndUpdate(id, { status }, { new: true }).populate('customer', 'firstName lastName email');
    if (!updated) return res.status(404).json({ error: 'Booking not found' });
    // Notify the booking owner about the status change
    try {
      await Notification.create({
        audience: 'user',
        recipient: updated.customer?._id || null,
        type: 'booking',
        title: `Booking ${status.charAt(0).toUpperCase() + status.slice(1)}`,
        message: `Your booking for ${updated.serviceSnapshot?.name || 'a service'} on ${new Date(updated.scheduledAt).toLocaleString()} is now ${status}.`,
        icon: status === 'confirmed' ? 'calendar-check' : status === 'completed' ? 'check-circle' : status === 'canceled' ? 'ban' : 'hourglass-half'
      });
    } catch (_) {}
    res.json(updated);
  } catch (e) {
    console.error('PATCH /api/bookings/:id/status error:', e);
    res.status(400).json({ error: 'Failed to update booking status' });
  }
});

// Admin: record payment
app.patch('/api/bookings/:id/payment', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { amount, method, notes } = req.body;
    const updated = await Booking.findByIdAndUpdate(
      id,
      {
        payment: {
          status: 'paid',
          method: method || 'cash',
          amount: amount || 0,
          notes: notes || '',
          paidAt: new Date()
        }
      },
      { new: true }
    );
    if (!updated) return res.status(404).json({ error: 'Booking not found' });
    try {
      await Notification.create({
        audience: 'user',
        recipient: updated.customer || null,
        type: 'booking',
        title: 'Payment Recorded',
        message: `Payment of ₱${(amount || 0).toFixed(2)} was recorded for your booking.`,
        icon: 'receipt'
      });
    } catch (_) {}
    res.json(updated);
  } catch (e) {
    console.error('PATCH /api/bookings/:id/payment error:', e);
    res.status(400).json({ error: 'Failed to record payment' });
  }
});

// Admin: delete booking (hard delete)
app.delete('/api/bookings/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await Booking.findByIdAndDelete(id);
    if (!deleted) return res.status(404).json({ error: 'Booking not found' });
    res.json({ success: true });
  } catch (e) {
    console.error('DELETE /api/bookings/:id error:', e);
    res.status(400).json({ error: 'Failed to delete booking' });
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
});

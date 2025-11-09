# Clean NXT Car Wash Application

A full-stack web application for managing a car wash business with customer and admin interfaces.

## Features

### Customer Features

- User registration and login
- Browse car wash services
- Book appointments
- View reservation history
- Manage profile and vehicle information

### Admin Features

- Dashboard with analytics
- Customer management
- Reservation management
- Service management
- Promotions management
- Analytics and reports

## Technology Stack

- **Backend**: Node.js, Express.js
- **Frontend**: EJS templates, CSS
- **Database**: MongoDB
- **Session Management**: express-session

## Project Structure

```
Carwash/
├── public/              # Static files
│   ├── css/            # CSS stylesheets (extracted from HTML)
│   ├── *.png           # Images
│   ├── *.jpg           # Images
│   ├── *.gif           # Images
│   └── *.mp4           # Videos
├── views/              # EJS templates
│   ├── login.ejs
│   ├── signup.ejs
│   ├── user_home.ejs
│   ├── user_booking.ejs
│   ├── user_profile.ejs
│   ├── user_reservation_history.ejs
│   ├── admin_dashboard.ejs
│   ├── admin_customer_list.ejs
│   ├── admin_reservation_list.ejs
│   ├── admin_edit_services.ejs
│   ├── admin_analytics.ejs
│   ├── admin_promos.ejs
│   └── admin_profile.ejs
├── server.js           # Express server
├── package.json        # Dependencies
├── .env               # Environment variables
└── convert.js         # HTML to EJS conversion script
```

## Installation

1. **Install Node.js and MongoDB**

   - Download and install Node.js from https://nodejs.org/
   - Download and install MongoDB from https://www.mongodb.com/try/download/community

2. **Install Dependencies**

   ```bash
   npm install
   ```

3. **Configure Environment Variables**

   - The `.env` file is already configured with:
     ```
     PORT=3000
     MONGODB_URI=mongodb://localhost:27017/carwash
     SESSION_SECRET=your-secret-key-change-in-production
     ```
   - Update `SESSION_SECRET` for production use

4. **Start MongoDB**
   - Make sure MongoDB is running on `localhost:27017`
   - Or update `MONGODB_URI` in `.env` to point to your MongoDB instance

## Running the Application

### Development Mode

```bash
npm start
```

### Development with Auto-Reload

```bash
npm run dev
```

The application will be available at: **http://localhost:3000**

### Accounts and Roles

- Roles supported: `admin`, `customer`
- A default admin user is seeded automatically on first run if missing:
  - Email: `admin@carwash.com`
  - Password: `admin123`
- New signups create `customer` users by default
- After login:
  - Admins are redirected to `/admin_dashboard`
  - Customers are redirected to `/user_home`
- Logout at: `/logout`

## Routes

### Public Routes

- `/` - Redirects to login
- `/login` - User login page
- `/signup` - User registration page
- `/logout` - Destroy session and redirect to login

### User Routes

Protected by session and role = customer:

- `/user_home` - User homepage with services
- `/user_booking` - Book a car wash service
- `/user_reservation_history` - View booking history
- `/user_profile` - Manage user profile

### Admin Routes

Protected by session and role = admin:

- `/admin_dashboard` - Admin dashboard
- `/admin_customer_list` - Customer management
- `/admin_reservation_list` - Reservation management
- `/admin_edit_services` - Service management
- `/admin_analytics` - Analytics and reports
- `/admin_promos` - Promotions management
- `/admin_profile` - Admin profile

## Database

The application connects to MongoDB database named `carwash`. The database will be created automatically when you first run the application.

## Design Features

- **Responsive Design**: All pages are mobile-friendly
- **Modern UI**: Glass-morphism effects, smooth animations
- **Video Backgrounds**: Dynamic backgrounds on login/signup
- **Icon Integration**: Font Awesome icons throughout
- **Consistent Styling**: Centralized CSS files for each page

## CSS Architecture

All CSS has been extracted from inline styles to separate files in `public/css/`:

- Each page has its own CSS file (e.g., `login.css`, `signup.css`)
- CSS files are linked in EJS templates
- All designs remain unchanged from original HTML

## Conversion Notes

- Original HTML files have been converted to EJS templates
- CSS extracted to separate files in `public/css/`
- Static assets (images, videos) moved to `public/` directory
- All internal links updated to use Express routes
- No design changes - all original styling preserved

## Important Notes

1. **MongoDB Connection**: Ensure MongoDB is running before starting the server
2. **Port**: Default port is 3000, can be changed in `.env`
3. **Static Files**: All images and videos are served from `public/` directory
4. **Session Secret**: Change the session secret in production for security

## Development

To add new features or modify existing ones:

1. **Add Routes**: Update `server.js` with new routes
2. **Create Views**: Add EJS files in `views/` directory
3. **Add Styles**: Create CSS files in `public/css/`
4. **Static Assets**: Place images/videos in `public/` directory

## Troubleshooting

### MongoDB Connection Issues

- Verify MongoDB is running: `mongod --version`
- Check MongoDB service is started
- Verify connection string in `.env`

### Port Already in Use

- Change PORT in `.env` file
- Or stop the process using port 3000

### Missing Dependencies

```bash
npm install
```

## Production Deployment

Before deploying to production:

1. Update `SESSION_SECRET` in `.env`
2. Set `cookie.secure: true` in session config for HTTPS
3. Configure MongoDB connection string for production database
4. Set `NODE_ENV=production`

### Cloud deployment (Render/Railway) and custom domains

This project runs on Node.js/Express and cannot be hosted directly on InfinityFree (PHP-only). Deploy it to a Node host (Render or Railway) and point your domain or subdomain to it. See `DEPLOYMENT.md` for step-by-step instructions, environment variables, and DNS guidance (including how to point an InfinityFree-managed subdomain via CNAME).

## License

This project is for educational/business purposes.

## Support

For issues or questions, please contact the development team.
"# cleannxt" 

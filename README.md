# BettrFitness Backend

A comprehensive fitness tracking application backend built with Node.js and Express.js following MVC (Model-View-Controller) architecture.

## 🚀 Features

- **MVC Architecture**: Clean separation of concerns with Models, Views, and Controllers
- **RESTful API**: Well-structured API endpoints for user management
- **Security**: Implemented with Helmet, CORS, and authentication middleware
- **Environment Configuration**: Flexible configuration for different environments
- **Error Handling**: Comprehensive error handling and logging
- **Template Engine**: EJS for server-side rendering
- **Middleware**: Custom authentication, logging, and validation middleware

## 📁 Project Structure

```
bettrfitness-bkend/
├── controllers/          # Route controllers
│   ├── homeController.js
│   └── userController.js
├── models/              # Data models
│   └── User.js
├── views/               # EJS templates
│   ├── index.ejs
│   ├── about.ejs
│   └── error.ejs
├── routes/              # Route definitions
│   ├── index.js
│   └── users.js
├── middleware/          # Custom middleware
│   ├── auth.js
│   └── logger.js
├── config/              # Configuration files
│   └── database.js
├── public/              # Static files
│   └── css/
│       └── style.css
├── logs/                # Application logs (auto-created)
├── app.js               # Main application file
├── .env                 # Environment variables
├── package.json         # Project dependencies
└── README.md           # Project documentation
```

## 🛠️ Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd bettrfitness-bkend
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure environment variables**
   - Copy `.env` file and update the values:
   ```env
   NODE_ENV=development
   PORT=3000
   DB_HOST=localhost
   DB_PORT=5432
   DB_NAME=bettrfitness
   DB_USER=your_username
   DB_PASSWORD=your_password
   JWT_SECRET=your_jwt_secret_key_here
   SESSION_SECRET=your_session_secret_here
   ```

## 🚀 Running the Application

### Development Mode
```bash
npm run dev
```

### Production Mode
```bash
npm start
```

The server will start on `http://localhost:3000` (or the port specified in your .env file).

## 📚 API Endpoints

### Home Routes
- `GET /` - Home page
- `GET /about` - About page

### User Routes
- `GET /users` - Get all users
- `GET /users/:id` - Get user by ID
- `POST /users` - Create new user
- `PUT /users/:id` - Update user
- `DELETE /users/:id` - Delete user

## 🔧 Available Scripts

- `npm start` - Start the production server
- `npm run dev` - Start the development server with nodemon
- `npm test` - Run tests (to be implemented)

## 🛡️ Security Features

- **Helmet**: Sets various HTTP headers for security
- **CORS**: Cross-Origin Resource Sharing configuration
- **Input Validation**: Middleware for validating user input
- **Authentication**: JWT-based authentication middleware
- **Error Handling**: Secure error responses

## 📝 Logging

The application includes comprehensive logging:
- **Access Logs**: All HTTP requests are logged
- **Error Logs**: Application errors are logged with stack traces
- **Performance Logs**: Slow requests are automatically detected and logged
- **Console Logs**: Development-friendly console output

## 🗄️ Database

The application is configured to work with PostgreSQL. Update the database configuration in:
- `.env` file for environment variables
- `config/database.js` for detailed database settings

## 🔄 Middleware

### Authentication Middleware (`middleware/auth.js`)
- `authenticateToken`: Verify JWT tokens
- `requireAdmin`: Check admin privileges
- `validateUserInput`: Validate user input data

### Logger Middleware (`middleware/logger.js`)
- `requestLogger`: Log all HTTP requests
- `errorLogger`: Log application errors
- `performanceLogger`: Monitor request performance

## 🎨 Frontend Templates

The application uses EJS templating engine with responsive design:
- Modern gradient backgrounds
- Clean, professional styling
- Mobile-responsive design
- Error pages with detailed information (in development mode)

## 🚀 Deployment

1. Set `NODE_ENV=production` in your environment
2. Configure production database settings
3. Set secure JWT and session secrets
4. Use a process manager like PM2 for production deployment

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## 📄 License

This project is licensed under the ISC License.

## 👨‍💻 Author

Ahmed

---

**Note**: This is a starter template. You'll need to implement actual database connections, authentication logic, and business-specific features based on your requirements.
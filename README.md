# 🎓 College ERP — Server

A robust **REST API backend** for the College ERP system, built with **Node.js + Express.js**. Handles authentication, student & faculty management, attendance, marks, timetable, notices, and more — deployed live on **Render**.

---

## 🔗 Links

| Resource       | URL                                                                 |
|----------------|---------------------------------------------------------------------|
| 💻 Frontend     | [college-ERP-client](https://college-erp-client-kappa.vercel.app) |
| 📁 Client Repo  | [gauravrajput4/college-ERP-client](https://github.com/gauravrajput4/college-ERP-client) |

---

## 🛠️ Tech Stack

| Category        | Technology                  |
|-----------------|-----------------------------|
| Runtime         | Node.js                     |
| Framework       | Express.js                  |
| Database        | MongoDB + Mongoose           |
| Authentication  | JWT (JSON Web Tokens)       |
| Password Hashing| Bcrypt                      |
| File Uploads    | Multer + Cloudinary         |
| Email Service   | Nodemailer                  |
| Deployment      | Render                      |

---

## ✨ Features

- 🔐 **JWT Authentication** — Secure login with role-based access (Admin, Faculty, Student)
- 🔑 **Password Hashing** — Bcrypt encryption for all passwords
- 👨‍🎓 **Student Management** — Full CRUD for student records
- 👨‍🏫 **Faculty Management** — Manage faculty profiles and assignments
- 📅 **Attendance** — Mark and retrieve attendance by subject/class
- 📝 **Marks & Results** — Store and fetch exam marks per student/subject
- 🗓️ **Timetable** — Class schedule management by department
- 📢 **Notices** — Create and manage college-wide announcements
- 🏫 **Departments & Subjects** — Academic structure management
- 🛡️ **Admin Panel APIs** — Full control for admin role
- 📁 **File Uploads** — Profile photos via Multer + Cloudinary
- 📧 **Email Notifications** — Nodemailer for password reset / alerts

---

## 📁 Project Structure

```
college-ERP-server/
├── config/
│   ├── db.js                  # MongoDB connection
│   └── cloudinary.js          # Cloudinary config
├── controllers/
│   ├── authController.js
│   ├── studentController.js
│   ├── facultyController.js
│   ├── attendanceController.js
│   ├── marksController.js
│   ├── timetableController.js
│   ├── noticeController.js
│   ├── subjectController.js
│   ├── departmentController.js
│   └── adminController.js
├── middleware/
│   ├── authMiddleware.js      # JWT verification
│   └── uploadMiddleware.js    # Multer config
├── models/
│   ├── User.js
│   ├── Student.js
│   ├── Faculty.js
│   ├── Attendance.js
│   ├── Marks.js
│   ├── Timetable.js
│   ├── Notice.js
│   ├── Subject.js
│   └── Department.js
├── routes/
│   ├── authRoutes.js
│   ├── studentRoutes.js
│   ├── facultyRoutes.js
│   ├── attendanceRoutes.js
│   ├── marksRoutes.js
│   ├── timetableRoutes.js
│   ├── noticeRoutes.js
│   ├── subjectRoutes.js
│   ├── departmentRoutes.js
│   └── adminRoutes.js
├── .env.example
├── server.js                  # Entry point
└── package.json
```

---

## ⚙️ Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) v14+
- [MongoDB](https://www.mongodb.com/) (local or Atlas)
- [Cloudinary](https://cloudinary.com/) account (for file uploads)
- A Gmail account (for Nodemailer)

### Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/gauravrajput4/college-ERP-server.git
   cd college-ERP-server
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Set up environment variables**
   ```bash
   cp .env.example .env
   ```

   Fill in your `.env` file:
   ```env
   PORT=5000
   MONGO_URI=mongodb+srv://<username>:<password>@cluster.mongodb.net/college-erp

   JWT_SECRET=your_super_secret_jwt_key
   JWT_EXPIRE=7d

   CLOUDINARY_CLOUD_NAME=your_cloud_name
   CLOUDINARY_API_KEY=your_api_key
   CLOUDINARY_API_SECRET=your_api_secret

   EMAIL_HOST=smtp.gmail.com
   EMAIL_PORT=587
   EMAIL_USER=your_email@gmail.com
   EMAIL_PASS=your_app_password

   CLIENT_URL=https://college-erp-client-kappa.vercel.app
   ```

4. **Start the development server**
   ```bash
   npm run dev
   ```
   API will be available at `http://localhost:5000`

---

## 📡 API Reference

### 🔐 Auth
| Method | Endpoint                    | Description            | Access |
|--------|-----------------------------|------------------------|--------|
| POST   | `/api/auth/login`           | Login (all roles)      | Public |
| POST   | `/api/auth/logout`          | Logout                 | Private|
| POST   | `/api/auth/forgot-password` | Send reset email       | Public |
| PUT    | `/api/auth/reset-password`  | Reset password         | Public |

### 👨‍🎓 Students
| Method | Endpoint              | Description          | Access |
|--------|-----------------------|----------------------|--------|
| GET    | `/api/students`       | Get all students     | Admin  |
| POST   | `/api/students`       | Add new student      | Admin  |
| GET    | `/api/students/:id`   | Get student by ID    | Admin  |
| PUT    | `/api/students/:id`   | Update student       | Admin  |
| DELETE | `/api/students/:id`   | Delete student       | Admin  |

### 👨‍🏫 Faculty
| Method | Endpoint             | Description         | Access |
|--------|----------------------|---------------------|--------|
| GET    | `/api/faculty`       | Get all faculty     | Admin  |
| POST   | `/api/faculty`       | Add new faculty     | Admin  |
| GET    | `/api/faculty/:id`   | Get faculty by ID   | Admin  |
| PUT    | `/api/faculty/:id`   | Update faculty      | Admin  |
| DELETE | `/api/faculty/:id`   | Delete faculty      | Admin  |

### 📅 Attendance
| Method | Endpoint                          | Description             | Access        |
|--------|-----------------------------------|-------------------------|---------------|
| POST   | `/api/attendance/mark`            | Mark attendance         | Faculty       |
| GET    | `/api/attendance/:subjectId`      | Get by subject          | Faculty/Admin |
| GET    | `/api/attendance/student/:id`     | Get student attendance  | Student/Admin |

### 📝 Marks
| Method | Endpoint                    | Description          | Access        |
|--------|-----------------------------|----------------------|---------------|
| POST   | `/api/marks`                | Add marks            | Faculty       |
| GET    | `/api/marks/student/:id`    | Get student marks    | Student/Admin |
| PUT    | `/api/marks/:id`            | Update marks         | Faculty       |

### 🗓️ Timetable
| Method | Endpoint                    | Description          | Access |
|--------|-----------------------------|----------------------|--------|
| GET    | `/api/timetable/:classId`   | Get class timetable  | All    |
| POST   | `/api/timetable`            | Create timetable     | Admin  |
| PUT    | `/api/timetable/:id`        | Update timetable     | Admin  |

### 📢 Notices
| Method | Endpoint              | Description       | Access |
|--------|-----------------------|-------------------|--------|
| GET    | `/api/notices`        | Get all notices   | All    |
| POST   | `/api/notices`        | Create notice     | Admin  |
| DELETE | `/api/notices/:id`    | Delete notice     | Admin  |

### 🏫 Departments & Subjects
| Method | Endpoint              | Description           | Access |
|--------|-----------------------|-----------------------|--------|
| GET    | `/api/departments`    | Get all departments   | All    |
| POST   | `/api/departments`    | Create department     | Admin  |
| GET    | `/api/subjects`       | Get all subjects      | All    |
| POST   | `/api/subjects`       | Create subject        | Admin  |

---

## 🔒 Role-Based Access

| Role    | Permissions                                               |
|---------|-----------------------------------------------------------|
| Admin   | Full access — manage students, faculty, all modules       |
| Faculty | Mark attendance, enter marks, view timetable              |
| Student | View own attendance, marks, timetable, notices            |

JWT token must be passed in every protected request header:
```
Authorization: Bearer <your_token>
```

---

## 🧪 Available Scripts

```bash
npm start        # Start production server
npm run dev      # Start with nodemon (hot reload)
```

---

## 🚀 Deployment on Render

1. Push your code to GitHub
2. Go to [render.com](https://render.com) → **New Web Service**
3. Connect your `college-ERP-server` GitHub repo
4. Set **Build Command**: `npm install`
5. Set **Start Command**: `npm start`
6. Add all environment variables from `.env` in the Render dashboard
7. Click **Deploy** 🚀

> ⚠️ On Render's free tier, the server spins down after inactivity. First request may take ~30 seconds to wake up.

---

## 🤝 Contributing

1. Fork the project
2. Create your branch: `git checkout -b feature/your-feature`
3. Commit changes: `git commit -m 'Add some feature'`
4. Push: `git push origin feature/your-feature`
5. Open a Pull Request

---

## 📌 Related Repositories

- 🖥️ **Frontend Client** → [college-ERP-client](https://github.com/gauravrajput4/college-ERP-client)

---

## 👤 Author

**Gaurav Rajput**
- GitHub: [@gauravrajput4](https://github.com/gauravrajput4)
- LinkedIn: *(add your LinkedIn URL)*

---

## 📄 License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.

---

## ⭐ Support

If this project helped you, give it a ⭐ on GitHub — it motivates a lot!

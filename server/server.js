// server.js
const express = require('express');
const mysql = require('mysql2');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
require('dotenv').config();

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "http://localhost:3000",
    methods: ["GET", "POST"]
  }
});

// Middleware
app.use(cors());
app.use(express.json());

// Database connection
const db = mysql.createConnection({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'shoe_store'
});

db.connect(err => {
  if (err) {
    console.error('Database connection error:', err);
    return;
  }
  console.log('Connected to MySQL database');
});

// API Routes
// Get sales summary
app.get('/api/sales/summary', (req, res) => {
  const query = `
    SELECT 
      SUM(total_amount) as totalRevenue,
      COUNT(*) as totalOrders,
      AVG(total_amount) as avgOrderValue
    FROM orders 
    WHERE order_date >= DATE_SUB(NOW(), INTERVAL 30 DAY)
  `;
  
  db.query(query, (err, results) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    res.json(results[0]);
  });
});

// Get daily sales for the last 30 days
app.get('/api/sales/daily', (req, res) => {
  const query = `
    SELECT 
      DATE(order_date) as date,
      SUM(total_amount) as revenue,
      COUNT(*) as orders
    FROM orders 
    WHERE order_date >= DATE_SUB(NOW(), INTERVAL 30 DAY)
    GROUP BY DATE(order_date)
    ORDER BY date
  `;
  
  db.query(query, (err, results) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    res.json(results);
  });
});

// Get top selling products
app.get('/api/products/top', (req, res) => {
  const query = `
    SELECT 
      p.product_name,
      p.category,
      p.price,
      SUM(oi.quantity) as units_sold,
      SUM(oi.quantity * oi.price) as revenue
    FROM order_items oi
    JOIN products p ON oi.product_id = p.id
    GROUP BY p.id
    ORDER BY units_sold DESC
    LIMIT 10
  `;
  
  db.query(query, (err, results) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    res.json(results);
  });
});

// Get sales by category
app.get('/api/sales/category', (req, res) => {
  const query = `
    SELECT 
      p.category,
      SUM(oi.quantity * oi.price) as revenue,
      SUM(oi.quantity) as units_sold
    FROM order_items oi
    JOIN products p ON oi.product_id = p.id
    GROUP BY p.category
  `;
  
  db.query(query, (err, results) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    res.json(results);
  });
});

// Get customer demographics
app.get('/api/customers/demographics', (req, res) => {
  const query = `
    SELECT 
      CASE 
        WHEN TIMESTAMPDIFF(YEAR, birth_date, CURDATE()) < 25 THEN 'Under 25'
        WHEN TIMESTAMPDIFF(YEAR, birth_date, CURDATE()) BETWEEN 25 AND 34 THEN '25-34'
        WHEN TIMESTAMPDIFF(YEAR, birth_date, CURDATE()) BETWEEN 35 AND 44 THEN '35-44'
        WHEN TIMESTAMPDIFF(YEAR, birth_date, CURDATE()) BETWEEN 45 AND 54 THEN '45-54'
        ELSE '55+'
      END as age_group,
      gender,
      COUNT(*) as count
    FROM customers
    GROUP BY age_group, gender
  `;
  
  db.query(query, (err, results) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    res.json(results);
  });
});

// Get recent orders
app.get('/api/orders/recent', (req, res) => {
  const query = `
    SELECT 
      o.id,
      o.order_date,
      o.total_amount,
      o.status,
      c.first_name,
      c.last_name,
      c.email
    FROM orders o
    JOIN customers c ON o.customer_id = c.id
    ORDER BY o.order_date DESC
    LIMIT 10
  `;
  
  db.query(query, (err, results) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    res.json(results);
  });
});

// WebSocket updates for new orders
setInterval(() => {
  const query = `
    SELECT 
      o.id,
      o.order_date,
      o.total_amount,
      c.first_name,
      c.last_name
    FROM orders o
    JOIN customers c ON o.customer_id = c.id
    WHERE o.order_date >= DATE_SUB(NOW(), INTERVAL 1 MINUTE)
  `;
  
  db.query(query, (err, results) => {
    if (err) {
      console.error('Error fetching new orders:', err);
      return;
    }
    
    if (results.length > 0) {
      io.emit('newOrder', results);
    }
  });
}, 30000); // Check for new orders every 30 seconds

// Start server
const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});


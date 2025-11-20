// server.js (Complete Backend Code)

const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const multer = require('multer'); 
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = 5000;
const MONGODB_URI = 'mongodb://localhost:27017/expenseDB'; // Verify this URL is correct

// --- Middleware and Configuration ---
app.use(cors()); 
app.use(express.json()); // Parses incoming JSON payloads
app.use(express.urlencoded({ extended: true })); // Parses URL-encoded data

// Create the 'uploads' directory for storing receipts
const UPLOAD_DIR = path.join(__dirname, 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR);
}

// *** CRITICAL STEP: Serve the uploaded files publicly ***
// Manager accesses receipts using http://localhost:5000/uploads/filename.jpg
app.use('/uploads', express.static(UPLOAD_DIR)); 

// --- MongoDB Connection ---
mongoose.connect(MONGODB_URI)
    .then(() => console.log('MongoDB connected successfully'))
    .catch(err => console.error('MongoDB connection error:', err));

// --- MongoDB Schema and Model ---
const expenseSchema = new mongoose.Schema({
    employeeId: Number,
    employeeName: String,
    amount: Number,
    currency: String,
    category: String,
    description: String,
    date: Date,
    receiptUrl: String, // Stores the server's public file path
    status: { type: String, default: 'Pending' },
    comments: { type: String, default: '' },
}, { timestamps: true });

const Expense = mongoose.model('Expense', expenseSchema);

// --- Multer Configuration for File Upload ---
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, UPLOAD_DIR); 
    },
    filename: (req, file, cb) => {
        // Creates a unique filename (timestamp + original name)
        cb(null, `${Date.now()}-${file.originalname.replace(/\s/g, '_')}`);
    }
});

const upload = multer({ 
    storage: storage,
    limits: { fileSize: 5 * 1024 * 1024 } // Max 5MB file size
});

// =================================================================
// 💰 API ROUTES
// =================================================================

// 1. POST /api/expenses (Submit New Expense with File)
// Multer middleware processes the file named 'receipt'
app.post('/api/expenses', upload.single('receipt'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'Receipt file is required.' });
        }
        
        // The URL is constructed using the static path and the filename
        const receiptPath = `http://localhost:${PORT}/uploads/${req.file.filename}`;

        const newExpense = new Expense({
            // Multer stores text fields in req.body for multipart/form-data
            ...req.body,
            date: new Date(req.body.date), 
            employeeId: parseInt(req.body.employeeId),
            amount: parseFloat(req.body.amount),
            receiptUrl: receiptPath, // Save the working URL to the DB
        });

        const savedExpense = await newExpense.save();
        res.status(201).json(savedExpense);
    } catch (error) {
        console.error('Error submitting expense:', error);
        // Clean up the uploaded file if DB save fails
        if (req.file) {
            fs.unlinkSync(req.file.path);
        }
        res.status(500).json({ error: 'Failed to submit expense. Check server logs.' });
    }
});


// 2. GET /api/expenses (Fetch All Expenses)
app.get('/api/expenses', async (req, res) => {
    try {
        const expenses = await Expense.find().sort({ createdAt: -1 });
        res.json(expenses);
    } catch (error) {
        console.error('Error fetching expenses:', error);
        res.status(500).json({ error: 'Failed to fetch expenses.' });
    }
});


// 3. PUT /api/expenses/:id (Update Expense Status)
app.put('/api/expenses/:id', async (req, res) => {
    const { status, comments } = req.body;
    try {
        if (!['Approved', 'Rejected'].includes(status)) {
             return res.status(400).json({ error: 'Invalid status value.' });
        }
        
        const updatedExpense = await Expense.findByIdAndUpdate(
            req.params.id,
            { status, comments },
            { new: true } 
        );

        if (!updatedExpense) {
            return res.status(404).json({ error: 'Expense not found.' });
        }
        res.json(updatedExpense);
    } catch (error) {
        console.error('Error updating expense status:', error);
        res.status(500).json({ error: 'Failed to update expense status.' });
    }
});


// --- Start Server ---
app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});
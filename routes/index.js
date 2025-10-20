const express = require('express');
const router = express.Router();

// GET / - Home route
router.get('/', (req, res) => {
  res.render('index', { 
    title: 'BettrFitness API',
    message: 'Welcome to BettrFitness Backend API'
  });
});

// GET /about - About route
router.get('/about', (req, res) => {
  res.render('about', { 
    title: 'About BettrFitness API',
    message: 'BettrFitness - Your comprehensive fitness tracking solution'
  });
});

module.exports = router;
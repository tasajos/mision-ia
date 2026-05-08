import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import './index.css';
import Home from './pages/Home.jsx';
import Game from './pages/Game.jsx';
import Admin from './pages/Admin.jsx';
import Live from './pages/Live.jsx';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/jugar" element={<Game />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="/live" element={<Live />} />
      </Routes>
    </BrowserRouter>
  </React.StrictMode>
);

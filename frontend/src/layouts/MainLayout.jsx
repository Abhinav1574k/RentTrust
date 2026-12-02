import React from 'react';
import { AIRentalAssistant } from '../components/AIRentalAssistant';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';

export function MainLayout({ children }) {
  return (
    <div className="flex min-h-screen flex-col bg-[#F6F7F5] text-[#1C2421]">
      <Navbar />
      <main className="flex-1">{children}</main>
      <Footer />
      <AIRentalAssistant />
    </div>
  );
}


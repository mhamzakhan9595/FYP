import React from 'react';
import { motion } from 'framer-motion';
import { Ticket, Send, Code2, MessageCircle, BriefcaseBusiness } from 'lucide-react';

const ProfessionalFooter = () => {
  const currentYear = new Date().getFullYear();

  const footerLinks = {
    Product: [
      { label: 'Features', href: '#' },
      { label: 'Pricing', href: '#' },
      { label: 'API', href: '#' },
      { label: 'Documentation', href: '#' },
    ],
    Company: [
      { label: 'About', href: '#' },
      { label: 'Blog', href: '#' },
      { label: 'Careers', href: '#' },
      { label: 'Contact', href: '#' },
    ],
    Legal: [
      { label: 'Privacy', href: '#' },
      { label: 'Terms', href: '#' },
      { label: 'Security', href: '#' },
      { label: 'Cookies', href: '#' },
    ],
    Connect: [
      { label: 'Twitter', href: '#' },
      { label: 'GitHub', href: '#' },
      { label: 'Discord', href: '#' },
      { label: 'LinkedIn', href: '#' },
    ],
  };

  return (
    <footer className="professional-footer">
      <div className="footer-gradient"></div>
      
      <div className="container">
        {/* Main Footer Content */}
        <div className="footer-main">
          {/* Brand Section */}
          <motion.div 
            className="footer-brand"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
          >
            <div className="footer-logo">
              <div className="footer-logo-icon"><Ticket size={20} strokeWidth={1.8} aria-hidden="true" /></div>
              <div className="footer-logo-text">
                <h3 className="footer-logo-title">BlockPass</h3>
                <p className="footer-logo-subtitle">Revolutionizing Ticketing</p>
              </div>
            </div>
            
            <p className="footer-description">
              A secure, transparent NFT-based ticketing platform built on blockchain technology.
              Eliminating fraud and empowering creators.
            </p>
            
            <div className="footer-social">
              {['Twitter', 'GitHub', 'Discord', 'LinkedIn'].map((platform) => (
                <motion.a
                  key={platform}
                  href="#"
                  className="social-link"
                  whileHover={{ scale: 1.1, y: -2 }}
                  whileTap={{ scale: 0.95 }}
                >
                  <span className="social-icon">
                    {platform === 'Twitter' && <Send size={16} strokeWidth={1.8} aria-hidden="true" />}
                    {platform === 'GitHub' && <Code2 size={16} strokeWidth={1.8} aria-hidden="true" />}
                    {platform === 'Discord' && <MessageCircle size={16} strokeWidth={1.8} aria-hidden="true" />}
                    {platform === 'LinkedIn' && <BriefcaseBusiness size={16} strokeWidth={1.8} aria-hidden="true" />}
                  </span>
                </motion.a>
              ))}
            </div>
          </motion.div>

          {/* Links Sections */}
          <div className="footer-links-grid">
            {Object.entries(footerLinks).map(([category, links]) => (
              <motion.div 
                key={category}
                className="footer-links-section"
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: 0.1 }}
              >
                <h4 className="footer-links-title">{category}</h4>
                <ul className="footer-links-list">
                  {links.map((link) => (
                    <li key={link.label}>
                      <motion.a
                        href={link.href}
                        className="footer-link"
                        whileHover={{ x: 4, color: 'var(--primary-600)' }}
                        transition={{ type: "spring", stiffness: 400 }}
                      >
                        {link.label}
                      </motion.a>
                    </li>
                  ))}
                </ul>
              </motion.div>
            ))}
          </div>
        </div>

        {/* Divider */}
        <div className="footer-divider"></div>

        {/* Bottom Footer */}
        <div className="footer-bottom">
          <div className="footer-bottom-content">
            <div className="footer-copyright">
              <p>
                © {currentYear} BlockPass Technologies. Built for FYP.
                <span className="copyright-divider">•</span>
                All rights reserved.
              </p>
            </div>

            <div className="footer-legal">
              <div className="tech-badges">
                <span className="tech-badge">Blockchain</span>
                <span className="tech-badge">Web3</span>
                <span className="tech-badge">NFT</span>
                <span className="tech-badge">Ethereum</span>
              </div>
              
              <div className="footer-legal-links">
                <a href="#" className="legal-link">Privacy Policy</a>
                <a href="#" className="legal-link">Terms of Service</a>
                <a href="#" className="legal-link">Cookie Policy</a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default ProfessionalFooter; // This line was missing
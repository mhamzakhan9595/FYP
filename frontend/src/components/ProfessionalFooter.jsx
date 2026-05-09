import React from 'react';
import { motion } from 'framer-motion';
import { Ticket } from 'lucide-react';

const ProfessionalFooter = () => {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="professional-footer">
      <div className="footer-gradient" />

      <div className="container">
        <div className="footer-main">
          <motion.div
            className="footer-brand"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
          >
            <div className="footer-logo">
              <div className="footer-logo-icon">
                <Ticket size={20} strokeWidth={1.8} aria-hidden="true" />
              </div>
              <div className="footer-logo-text">
                <h3 className="footer-logo-title">BlockPass</h3>
                <p className="footer-logo-subtitle">NFT ticketing marketplace</p>
              </div>
            </div>

            <p className="footer-description">
              Secure, transparent event tickets — discover events, buy official or resale listings, and manage your passes in one place.
            </p>
          </motion.div>

          <div className="footer-links-grid" style={{ gridTemplateColumns: '1fr', maxWidth: '420px' }}>
            <motion.div
              className="footer-links-section"
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: 0.05 }}
            >
              <h4 className="footer-links-title">Resources</h4>
              <p className="footer-description" style={{ marginTop: '0.5rem', fontSize: '0.9rem' }}>
                Product documentation, legal policies, and support channels will be published here before public launch.
              </p>
            </motion.div>
          </div>
        </div>

        <div className="footer-divider" />

        <div className="footer-bottom">
          <div className="footer-bottom-content">
            <div className="footer-copyright">
              <p>
                © {currentYear} BlockPass
                <span className="copyright-divider">•</span>
                University / FYP project — not a live commercial service
              </p>
            </div>

            <div className="footer-legal">
              <div className="tech-badges">
                <span className="tech-badge">Blockchain</span>
                <span className="tech-badge">Web3</span>
                <span className="tech-badge">NFT</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default ProfessionalFooter;

"use client";

import React, { useEffect, useMemo } from "react";
import { AlertTriangle, CheckCircle2, Moon, Sun, Wallet, XCircle } from "lucide-react";
import { useTheme } from "../../contexts/ThemeContext";
import "./animated-sign-in.css";

type AnimatedWalletSignInProps = {
  title?: string;
  subtitle?: string;
  connectLabel?: string;
  connectingLabel?: string;
  onConnect: () => void;
  loading?: boolean;
  hasWallet?: boolean;
  backendStatus?: boolean;
  error?: string;
  walletName?: string;
  networkLabel?: string;
};

const AnimatedWalletSignIn: React.FC<AnimatedWalletSignInProps> = ({
  title = "BlockPass",
  subtitle = "Secure wallet sign in",
  connectLabel = "Connect MetaMask",
  connectingLabel = "Connecting...",
  onConnect,
  loading = false,
  hasWallet = false,
  backendStatus = false,
  error = "",
  walletName = "MetaMask",
  networkLabel = "Use the network your wallet prompts for",
}) => {
  const { theme, toggleTheme } = useTheme();
  const isDarkMode = theme === "dark";

  const canConnect = useMemo(() => hasWallet && backendStatus && !loading, [hasWallet, backendStatus, loading]);

  useEffect(() => {
    const canvas = document.getElementById("wallet-particles") as HTMLCanvasElement | null;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const setCanvasSize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };

    setCanvasSize();
    window.addEventListener("resize", setCanvasSize);

    class Particle {
      x: number;
      y: number;
      size: number;
      speedX: number;
      speedY: number;
      color: string;

      constructor() {
        this.x = Math.random() * canvas.width;
        this.y = Math.random() * canvas.height;
        this.size = Math.random() * 2.2 + 0.7;
        this.speedX = (Math.random() - 0.5) * 0.35;
        this.speedY = (Math.random() - 0.5) * 0.35;
        this.color = isDarkMode
          ? `rgba(255,255,255,${Math.random() * 0.18})`
          : `rgba(79,70,229,${Math.random() * 0.16})`;
      }

      update() {
        this.x += this.speedX;
        this.y += this.speedY;
        if (this.x > canvas.width) this.x = 0;
        if (this.x < 0) this.x = canvas.width;
        if (this.y > canvas.height) this.y = 0;
        if (this.y < 0) this.y = canvas.height;
      }

      draw() {
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const particles: Particle[] = [];
    const particleCount = Math.min(120, Math.floor((canvas.width * canvas.height) / 16500));
    for (let i = 0; i < particleCount; i++) {
      particles.push(new Particle());
    }

    let animationId = 0;
    const animate = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const particle of particles) {
        particle.update();
        particle.draw();
      }
      animationId = requestAnimationFrame(animate);
    };

    animate();
    return () => {
      cancelAnimationFrame(animationId);
      window.removeEventListener("resize", setCanvasSize);
    };
  }, [isDarkMode]);

  return (
    <div className="wallet-login-container">
      <canvas id="wallet-particles" className="wallet-particles-canvas" />

      <button
        type="button"
        className="wallet-theme-toggle"
        onClick={() => toggleTheme()}
        aria-label={isDarkMode ? "Switch to light theme" : "Switch to dark theme"}
      >
        {isDarkMode ? <Sun size={18} /> : <Moon size={18} />}
      </button>

      <div className="wallet-login-card">
        <div className="wallet-login-header">
          <div className="wallet-icon-shell">
            <Wallet size={28} />
          </div>
          <h1>{title}</h1>
          <p>{subtitle}</p>
        </div>

        {!backendStatus && (
          <div className="wallet-alert warning">
            <AlertTriangle size={16} />
            <div>
              <strong>Service unavailable</strong>
              <p>We can&apos;t reach the BlockPass server. Check that the backend is running, then try again.</p>
            </div>
          </div>
        )}

        {error && (
          <div className="wallet-alert error">
            <XCircle size={16} />
            <div>
              <strong>Connection Error</strong>
              <p>{error}</p>
            </div>
          </div>
        )}

        <button type="button" className="wallet-login-button" onClick={onConnect} disabled={!canConnect}>
          {loading ? connectingLabel : connectLabel}
        </button>

        {!hasWallet && (
          <div className="wallet-install-box">
            <p>{walletName} not detected.</p>
            <a href="https://metamask.io/download/" target="_blank" rel="noreferrer">
              Install {walletName}
            </a>
          </div>
        )}

        <div className="wallet-requirements">
          <p>Before you connect</p>
          <ul>
            <li>
              {hasWallet ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
              {walletName} installed
            </li>
            <li>
              <CheckCircle2 size={14} />
              {networkLabel}
            </li>
            <li>
              {backendStatus ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
              BlockPass server reachable
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
};

export default AnimatedWalletSignIn;

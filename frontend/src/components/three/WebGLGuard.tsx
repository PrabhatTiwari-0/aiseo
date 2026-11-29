"use client";

import React, { Component, type ReactNode, useEffect, useState } from "react";

interface Props {
  children: ReactNode;
  fallback: ReactNode;
}

interface State {
  hasError: boolean;
}

class CanvasErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

export function WebGLGuard({ children, fallback }: Props) {
  const [supported, setSupported] = useState<boolean>(true);

  useEffect(() => {
    try {
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("webgl2") || canvas.getContext("webgl");
      if (!ctx) setSupported(false);
    } catch {
      setSupported(false);
    }
  }, []);

  if (!supported) return <>{fallback}</>;
  return <CanvasErrorBoundary fallback={fallback}>{children}</CanvasErrorBoundary>;
}

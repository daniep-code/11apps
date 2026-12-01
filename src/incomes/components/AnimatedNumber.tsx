
import React, { useState, useEffect, useRef } from 'react';

// Easing function for a smoother, more natural animation
const easeOutCubic = (t: number): number => 1 - Math.pow(1 - t, 3);

const AnimatedNumber = ({ 
    value, 
    formatter,
    duration = 400 // Animation duration in milliseconds
}: { 
    value: number;
    formatter: (n: number) => string;
    duration?: number;
}) => {
    const [displayValue, setDisplayValue] = useState(0); // Start display at 0
    // Fix: Initialize useRef with null to satisfy TypeScript environments that expect an argument for useRef.
    const frameRef = useRef<number | null>(null);
    const startValueRef = useRef(0);
    const targetValueRef = useRef(value);

    useEffect(() => {
        startValueRef.current = displayValue; // Start from whatever is currently displayed
        targetValueRef.current = value; // The new target
        let startTime: number | null = null;

        const animate = (timestamp: number) => {
            if (!startTime) {
                startTime = timestamp;
            }

            const elapsedTime = timestamp - startTime;
            const progress = Math.min(elapsedTime / duration, 1);
            const easedProgress = easeOutCubic(progress);

            const currentValue = startValueRef.current + (targetValueRef.current - startValueRef.current) * easedProgress;
            setDisplayValue(currentValue);

            if (progress < 1) {
                frameRef.current = requestAnimationFrame(animate);
            }
        };

        frameRef.current = requestAnimationFrame(animate);

        return () => {
            if (frameRef.current) {
                cancelAnimationFrame(frameRef.current);
            }
        };
    }, [value, duration]); // Rerun only when value or duration props change

    return <span>{formatter(displayValue)}</span>;
};

export default AnimatedNumber;

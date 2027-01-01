// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

export const createTransfer = () => {
    const listeners: { [key: string]: Function[] } = {};
    const on = (event: string, callback: Function) => {
        (listeners[event] || (listeners[event] = [])).push(callback);
    };
    const emit = (event: string, ...args: any[]) => {
        listeners[event]?.forEach((callback) => callback(...args));
    };

    return {on, emit};
};
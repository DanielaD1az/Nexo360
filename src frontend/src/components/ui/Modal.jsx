import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useAccessibility } from '../../context/AccessibilityContext';
import { X } from 'lucide-react';

export const Modal = React.forwardRef(
  ({
    isOpen,
    onClose,
    title,
    children,
    footer,
    size = 'md',
    showClose = true,
    closeOnOverlay = true,
    closeOnEscape = true,
    initialFocusRef,
    className = '',
    voiceLabel,
    ...props
  }, ref) => {
    const { getVoiceProps } = useAccessibility();
    const modalRef = useRef(null);
    const previousActiveElement = useRef(null);
    const voiceProps = voiceLabel ? getVoiceProps(voiceLabel) : {};

    const setCombinedRef = (node) => {
      modalRef.current = node;
      if (typeof ref === 'function') ref(node);
      else if (ref && typeof ref === 'object') ref.current = node;
    };

    const sizeStyles = {
      sm: 'max-w-md',
      md: 'max-w-lg',
      lg: 'max-w-2xl',
      xl: 'max-w-4xl',
      full: 'max-w-[95vw]',
    };

    useEffect(() => {
      if (isOpen) {
        previousActiveElement.current = document.activeElement;
        document.body.style.overflow = 'hidden';
        if (initialFocusRef?.current) {
          initialFocusRef.current.focus();
        } else {
          modalRef.current?.focus();
        }
      } else {
        document.body.style.overflow = '';
        previousActiveElement.current?.focus();
      }
      return () => {
        document.body.style.overflow = '';
      };
    }, [isOpen, initialFocusRef]);

    useEffect(() => {
      if (!isOpen || !closeOnEscape) return;
      const handleKeyDown = (e) => {
        if (e.key === 'Escape') onClose?.();
      };
      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, closeOnEscape, onClose]);

    if (!isOpen) return null;

    const modalContent = (
      <div
        className="nexo-glass-backdrop fixed inset-0 z-[100] flex items-center justify-center p-4 animate-fade-in overscroll-contain"
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? 'modal-title' : undefined}
        {...voiceProps}
      >
        <div
          className="absolute inset-0"
          onClick={closeOnOverlay ? onClose : undefined}
          aria-hidden="true"
        />
        <div
          ref={setCombinedRef}
          tabIndex={-1}
          className={`nexo-glass-modal relative z-10 w-full ${sizeStyles[size]} max-h-[90vh] flex flex-col rounded-2xl border animate-scale-in overflow-hidden overscroll-contain ${className}`}
          {...props}
        >
          {(title || showClose) && (
            <header className="nexo-glass-header flex items-center justify-between p-6 border-b shrink-0">
              {title && (
                <h2 id="modal-title" className="text-xl font-bold text-[#001B2E]">
                  {title}
                </h2>
              )}
              {showClose && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Cerrar modal"
                  className="min-h-[44px] min-w-[44px] p-2 rounded-xl text-slate-500 hover:text-[#001B2E] hover:bg-[#EAF2FA] transition-colors flex items-center justify-center focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-gold"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              )}
            </header>
          )}
          <div className="p-6 flex-1 overflow-y-auto overscroll-contain bg-white">
            {children}
          </div>
          {footer && (
            <footer className="nexo-glass-footer px-6 py-4 border-t flex items-center justify-between gap-3 shrink-0 rounded-b-2xl">
              {footer}
            </footer>
          )}
        </div>
      </div>
    );

    if (typeof document === 'undefined') return modalContent;
    return createPortal(modalContent, document.body);
  }
);

Modal.displayName = 'Modal';

export default Modal;
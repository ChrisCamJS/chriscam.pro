import { useState, useEffect } from 'react';
import { ArrowUp } from 'lucide-react';

const ScrollToTop = () => {
    const [isVisible, setIsVisible] = useState(false);
    const [bottomOffset, setBottomOffset] = useState(20);

    useEffect(() => {
        const updatePosition = () => {
            setIsVisible(window.scrollY > 300);

            const footer = document.querySelector('footer');
            if (footer) {
                const rect = footer.getBoundingClientRect();
                const overlap = Math.max(0, window.innerHeight - rect.top);
                setBottomOffset(20 + overlap);
            } else {
                setBottomOffset(20);
            }
        };

        updatePosition();
        window.addEventListener('scroll', updatePosition, { passive: true });
        window.addEventListener('resize', updatePosition, { passive: true });

        return () => {
            window.removeEventListener('scroll', updatePosition);
            window.removeEventListener('resize', updatePosition);
        };
    }, []);

    const handleClick = () => {
        window.scrollTo({
            top: 0,
            behavior: 'smooth',
        });
    };

    return (
        <button
            type="button"
            onClick={handleClick}
            aria-label="Scroll to top"
            style={{ bottom: `${bottomOffset}px` }}
            className={`fixed right-5 z-40 flex items-center gap-2 px-4 sm:px-5 py-2.5 sm:py-3 rounded-lg text-white bg-slate-700/95 shadow-md transition-opacity duration-300 ease-in-out hover:bg-orange-500 ${
                isVisible ? 'opacity-95 visible' : 'opacity-0 invisible pointer-events-none'
            }`}
        >
            <span className="hidden sm:inline">Scroll to Top</span>
            <ArrowUp className="w-5 h-5" />
        </button>
    );
};

export default ScrollToTop;

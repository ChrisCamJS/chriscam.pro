// src/components/Portfolio/Portfolio.jsx
import { ExternalLink } from 'lucide-react';
import { useSiteData } from '../../context/SiteDataContext';

export default function Portfolio() {
  const { portfolio } = useSiteData();

  return (
    <section id="projects" className="py-20 bg-surface border-t border-border">
      <div className="max-w-7xl mx-auto px-6">
        <div className="text-center mb-16">
          <h2 className="text-4xl font-bold text-text-main mb-4">Featured Work</h2>
          <p className="text-lg text-text-muted max-w-2xl mx-auto">
            A selection of my best architectural builds, ranging from Headless React applications to full-stack PHP ecosystems.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-10">
          {portfolio.map((project) => (
            <div
              key={project.id}
              className="bg-white rounded-xl shadow-md overflow-hidden hover:-translate-y-2 hover:shadow-xl transition-all duration-300 border border-gray-100 flex flex-col group"
            >
              <div className="h-56 overflow-hidden relative bg-slate-100">
                <img
                  src={project.image_url}
                  alt={project.title}
                  width="800"
                  height="400"
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover transform group-hover:scale-110 transition duration-500"
                />
                {project.overlay_text && (
                  <div className="absolute inset-0 bg-slate-900/60 flex items-center justify-center opacity-0 group-hover:opacity-100 transition duration-300">
                    <span className="text-white font-bold text-lg tracking-wide px-4 text-center">
                      {project.overlay_text}
                    </span>
                  </div>
                )}
              </div>

              <div className="p-6 grow flex flex-col">
                <h3 className="text-xl font-bold text-text-main mb-2">{project.title}</h3>
                <p className="text-text-muted text-sm mb-6 grow leading-relaxed">
                  {project.description}
                </p>

                {Array.isArray(project.tags) && project.tags.length > 0 && (
                  <div className="flex flex-wrap gap-2 mb-6 mt-auto">
                    {project.tags.map((tag, index) => (
                      <span
                        key={index}
                        className={`px-3 py-1 text-xs font-semibold rounded-full ${tag.bg || 'bg-blue-100'} ${tag.text || 'text-blue-700'}`}
                      >
                        {tag.name}
                      </span>
                    ))}
                  </div>
                )}

                {project.live_url && (
                  <div className="flex justify-between items-center pt-4 border-t border-gray-100 mt-auto">
                    <a
                      href={project.live_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary font-bold hover:text-orange-500 transition-colors flex items-center gap-1 group/link"
                    >
                      View Live Project
                      <ExternalLink className="w-4 h-4 transform group-hover/link:translate-x-1 transition-transform" />
                    </a>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

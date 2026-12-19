import Image from "next/image";
import { ArrowRight, ArrowUpRight, X } from "lucide-react";
import { CASE_MEDIA } from "@/data/caseStudies";
import type { Project } from "@/data/projects";
import "./case-study.css";

type CaseProps = {
  project: Project;
  next: Project;
  backHref: string;
};

function ProjectMedia({ art }: { art: NonNullable<Project["featured"]>["art"] }) {
  const media = CASE_MEDIA[art];
  if (media.kind === "diagram") {
    return (
      <figure className={`case-flow case-flow-${art}`}>
        <figcaption className="micro">Workflow illustration</figcaption>
        <ol>
          {media.steps.map((step, index) => (
            <li key={step}>
              {index > 0 && <ArrowRight aria-hidden="true" strokeWidth={1.25} />}
              <span>{step}</span>
            </li>
          ))}
        </ol>
      </figure>
    );
  }

  return (
    <div className={`case-gallery case-gallery-${art}`}>
      {media.images.map(({ src, alt }) => (
        <a key={src} href={`/cases/${src}.webp`} target="_blank" rel="noopener" aria-label={`View full size: ${alt}`}>
          <Image src={`/cases/${src}.webp`} width={media.width} height={media.height} alt={alt} />
        </a>
      ))}
    </div>
  );
}

export function ArchivePoster({ project }: { project: Project }) {
  const initials = project.title.split(" ").map((word) => word[0]).join("");
  return (
    <div className="case-poster" data-project={project.id} aria-hidden="true">
      <span>{initials}</span>
      <div className="micro flex justify-between gap-4">
        <span>{project.category}</span>
        <span>{project.year}</span>
      </div>
    </div>
  );
}

export default function CaseStudy({ project, next, backHref }: CaseProps) {
  const { title, featured, sections, links } = project;
  return (
    <>
      <section key={project.id} className="panel case-info" aria-labelledby="case-title">
        <a href={backHref} className="case-close" aria-label="Close project">
          <X size={24} strokeWidth={1.5} aria-hidden="true" />
        </a>
        <h1 id="case-title">{title}</h1>
        <p className="case-summary">{featured?.description ?? sections[0]?.body}</p>
        <dl className="case-facts">
          <div>
            <dt className="micro">Focus</dt>
            <dd>{project.category}</dd>
          </div>
          <div>
            <dt className="micro">Period</dt>
            <dd>{project.period}</dd>
          </div>
          <div>
            <dt className="micro">Stack</dt>
            <dd>{project.stack}</dd>
          </div>
          {links.length > 0 && (
            <div>
              <dt className="micro">Links</dt>
              <dd className="case-links flex flex-wrap gap-x-5">
                {links.map(({ label, href }) => (
                  <a key={href} href={href} target="_blank" rel="noopener" className="inline-flex items-center gap-1">
                    {label}
                    <ArrowUpRight size={16} strokeWidth={1.7} aria-hidden="true" />
                  </a>
                ))}
              </dd>
            </div>
          )}
        </dl>
      </section>
      <section key={`media-${project.id}`} className="panel case-work" aria-label={`${title} details`} tabIndex={0}>
        {featured ? (
          <Image
            className="case-cover"
            src={`/covers/${featured.art}.webp`}
            width={1254}
            height={1254}
            alt=""
            loading="eager"
          />
        ) : (
          <ArchivePoster project={project} />
        )}
        {sections.slice(featured ? 0 : 1).map(({ heading, body }) => (
          <div className="case-text" key={heading ?? body}>
            {heading && <h2>{heading}</h2>}
            <p>{body}</p>
          </div>
        ))}
        {featured && <ProjectMedia art={featured.art} />}
        <a className="case-next" href={`${backHref === "#archive" ? "#archive" : "#work"}/${next.id}`}>
          <span className="micro">Next project</span>
          <span className="flex items-center justify-between gap-4">
            {next.title}
            <ArrowRight className="shrink-0" size="1em" strokeWidth={1.3} aria-hidden="true" />
          </span>
        </a>
      </section>
    </>
  );
}

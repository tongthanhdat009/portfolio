import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import { useState, type ReactNode } from "react";
import { PROJECTS, type Project } from "@/data/projects";
import { ArchivePoster } from "./CaseStudy";
import "./archive.css";

function Preview({ project }: { project: Project }) {
  return project.featured ? (
    <Image src={"/covers/" + project.featured.art + ".webp"} width={1254} height={1254} alt="" />
  ) : <ArchivePoster project={project} />;
}

type ArchiveProps = {
  navigation: ReactNode;
  initial: Project;
};

export default function Archive({ navigation, initial }: ArchiveProps) {
  const [current, setCurrent] = useState(initial);

  return (
    <>
      <section className="panel archive-intro" aria-labelledby="archive">
        <h1 id="archive">Archive</h1>
        <div className="archive-preview" key={current.id}>
          <Preview project={current} />
        </div>
        <p className="micro">{PROJECTS.length} projects</p>
      </section>
      <section className="panel directory" aria-label="All projects">
        {navigation}
        <div className="archive-list">
          {PROJECTS.map((project) => (
            <a
              href={"#archive/" + project.id}
              key={project.id}
              onPointerMove={(event) => {
                if (event.pointerType === "mouse" && current !== project) setCurrent(project);
              }}
              onFocus={() => setCurrent(project)}
              data-selected={project === current}
            >
              <div className="archive-thumb"><Preview project={project} /></div>
              <span className="archive-name">{project.title}</span>
              <span className="archive-category">{project.category}</span>
              <span className="micro">{project.year}</span>
              <ArrowUpRight size={20} strokeWidth={1.4} aria-hidden="true" />
            </a>
          ))}
        </div>
      </section>
    </>
  );
}

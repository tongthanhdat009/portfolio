import type { ReactNode } from "react";
import Image from "next/image";
import { ArrowDown, ArrowUpRight } from "lucide-react";
import { ABOUT, EXPERIENCE, MILESTONES } from "@/data/background";
import { PORTFOLIO_PROFILE as profile } from "@/data/portfolio";
import "./about.css";

const recentFirst = [...EXPERIENCE].reverse();

export default function About({ navigation }: { navigation: ReactNode }) {
  return (
    <>
      <section className="panel about-profile" id="about" aria-labelledby="about-name">
        <div className="micro flex flex-wrap items-center justify-between gap-3">
          <span>{profile.city}</span>
          <span className="about-availability">{profile.availability}</span>
        </div>

        <div className="about-intro">
          <h1 id="about-name">{profile.name}</h1>
          <p className="about-role">{profile.role}</p>
          <p className="about-bio">{ABOUT.bio}</p>
        </div>

        <div className="about-links flex flex-wrap items-center gap-x-5 gap-y-1">
          {profile.socials.map(({ label, url }) => (
            <a href={url} key={url} target="_blank" rel="noreferrer">
              {label} <ArrowUpRight size={17} aria-hidden="true" />
            </a>
          ))}
          <a className="ml-auto" href={profile.resumeUrl} download={profile.resumeFilename}>
            Download CV <ArrowDown size={17} aria-hidden="true" />
          </a>
        </div>
      </section>

      <section className="panel about-background" aria-label="Background">
        {navigation}
        <div className="about-scroll">
          <Image
            className="about-cover"
            src="/covers/saigon.webp"
            alt="A cat watches the sun set behind the Saigon skyline."
            width={1254}
            height={1254}
          />
          <div className="about-history">
            <section id="experience">
              <h2>Experience</h2>
              {recentFirst.map(({ period, organization, role, summary }) => (
                <article key={organization + period} className="about-row">
                  <p className="micro">{period}</p>
                  <div>
                    <h3>{organization}</h3>
                    <p className="about-position">{role}</p>
                    <p className="about-detail">{summary}</p>
                  </div>
                </article>
              ))}
            </section>

            <section id="credentials">
              <h2>Recognition</h2>
              {MILESTONES.map(({ title, caption, href }) => (
                <article key={title} className="about-award">
                  <h3>
                    {href ? (
                      <a href={href} target="_blank" rel="noreferrer">
                        {title} <ArrowUpRight size={22} aria-hidden="true" />
                      </a>
                    ) : title}
                  </h3>
                  <p className="about-detail">{caption}</p>
                </article>
              ))}
            </section>

            <section id="skills">
              <h2>Toolkit</h2>
              <dl>
                {ABOUT.toolkit.map(({ area, tools }) => (
                  <div key={area} className="about-row">
                    <dt className="micro">{area}</dt>
                    <dd>{tools}</dd>
                  </div>
                ))}
              </dl>
            </section>

            <section id="contact" className="about-contact">
              <h2>{profile.contactLabel}</h2>
              <a href={`mailto:${profile.email}`}>
                {profile.email} <ArrowUpRight size="1em" aria-hidden="true" />
              </a>
            </section>
          </div>
        </div>
      </section>
    </>
  );
}

import {Link} from "react-router";
import {type ReactNode} from "react";
import "../visuals/styles/shared/inbox.css";
import "../visuals/styles/shared/request-detail.css";

export function WorkRequestDetailLayout({management,children}:{management:boolean;children:ReactNode}){
  return <s-page heading="JILL HQ — WORK / Request details" inlineSize="large">
    <s-section>
      <main className="jill-inbox jill-request" aria-label="Request workspace">
        <nav className="jill-inbox__nav" aria-label="Request navigation">
          <Link className="jill-inbox__back" to="/app/requests">← Requests</Link>
          <span className="jill-inbox__readonly">WORK · {management?"MANAGEMENT":"READ ONLY"}</span>
        </nav>
        {children}
      </main>
    </s-section>
  </s-page>;
}

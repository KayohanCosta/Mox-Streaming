import { useEffect } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import Navbar from "@/components/Navbar";
import SiteFooter from "@/components/SiteFooter";

const pages = {
  termos: {title:"Termos de uso",description:"Os termos oficiais da MOX ainda estão em elaboração. Esta página é provisória e não constitui um documento contratual final.",note:"A versão definitiva, incluindo as condições de acesso e utilização do serviço, deverá passar por revisão antes de ser publicada."},
  privacidade: {title:"Política de privacidade",description:"A política oficial da MOX ainda está em elaboração. Esta página provisória não substitui um aviso de privacidade completo.",note:"As informações sobre tratamento de dados, armazenamento, direitos dos usuários e canais de atendimento deverão ser confirmadas e revisadas na versão definitiva."},
  contato: {title:"Contato",description:"O canal oficial de atendimento da MOX ainda não foi definido.",note:"Esta página será atualizada com os dados de contato confirmados. Não há formulário de envio ativo no momento."},
} as const;

export default function InstitutionalPage({page}:{page:keyof typeof pages}) {
  const info=pages[page];
  useEffect(()=>{document.title=`${info.title} | MOX`;},[info.title]);
  return <div className="min-h-screen bg-background"><Navbar/><main className="browse-page institutional-page">
    <Link to="/" className="action-secondary"><ArrowLeft size={18} aria-hidden="true"/> Voltar ao início</Link>
    <article><h1>{info.title}</h1><p className="institutional-review">Documento provisório · Em revisão</p><p>{info.description}</p><p>{info.note}</p></article>
  </main><SiteFooter/></div>;
}

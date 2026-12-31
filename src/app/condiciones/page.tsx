import { LegalPage } from "@/components/LegalPage";
import { appConfig } from "@/config/app";

export const metadata = { title: `Condiciones · ${appConfig.name}` };

export default function CondicionesPage() {
  return (
    <LegalPage title="Condiciones de uso">
      <h2>Qué es</h2>
      <p>{appConfig.name} es una herramienta para organizar a la familia: hijos, custodia, cuidado de mayores, calendario, gastos y mensajes.</p>
      <h2>Tu cuenta</h2>
      <ul>
        <li>Eres responsable de lo que apuntas y de a quién invitas.</li>
        <li>Solo invita a personas que deban ver esa información.</li>
        <li>Guarda tu contraseña; si la olvidas, puedes cambiarla desde «Entrar».</li>
      </ul>
      <h2>Salud</h2>
      <p>La app ayuda a recordar medicación y citas, pero no es un producto sanitario: sigue siempre las indicaciones del médico y del prospecto.</p>
      <h2>Precio</h2>
      <p>[Gratis / plan de pago: precio, renovación y cómo cancelar].</p>
      <h2>Cambios y baja</h2>
      <p>Podemos mejorar la app y estas condiciones avisándote antes. Puedes darte de baja cuando quieras desde Ajustes.</p>
      <h2>Contacto</h2>
      <p>[Email de soporte].</p>
    </LegalPage>
  );
}

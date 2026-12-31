import { LegalPage } from "@/components/LegalPage";
import { appConfig } from "@/config/app";

export const metadata = { title: `Privacidad · ${appConfig.name}` };

export default function PrivacidadPage() {
  return (
    <LegalPage title="Política de privacidad">
      <h2>Quién es el responsable</h2>
      <p>[Nombre o empresa, NIF, dirección y email de contacto]. Para cualquier duda sobre tus datos escribe a [email].</p>
      <h2>Qué datos guardamos</h2>
      <ul>
        <li>Tu cuenta: email y contraseña (cifrada).</li>
        <li>Lo que apuntáis en la app: personas y relaciones, calendario, custodia y turnos, gastos, tareas, mensajes, fotos y documentos.</li>
        <li>Datos de salud (medicación, citas, vacunas, mediciones). Son datos especialmente protegidos: solo se guardan porque tú los apuntas y para organizaros.</li>
        <li>Los avisos del móvil: un identificador técnico para poder enviártelos.</li>
      </ul>
      <h2>Para qué</h2>
      <p>Solo para que tu familia se organice: enseñar a cada persona lo que le toca y enviar avisos. No vendemos datos, no hay publicidad y no se usan para otros fines.</p>
      <h2>Quién los ve</h2>
      <p>Solo las personas de cada círculo, según el permiso que tengan (todo, cuidador, solo calendario…). Las reglas están en la propia base de datos.</p>
      <h2>Dónde están</h2>
      <p>En servidores de la Unión Europea (Supabase, Frankfurt), cifrados en reposo y en tránsito. Proveedores: Supabase (base de datos y archivos) y Vercel (publicación de la web), con contrato de encargado del tratamiento.</p>
      <h2>Menores</h2>
      <p>Los datos de los niños los apuntan sus padres o tutores, que son quienes deciden quién los ve.</p>
      <h2>Cuánto tiempo</h2>
      <p>Mientras uses la app. Si borras tu cuenta, se borran tu acceso, tu email y tus avisos; lo compartido con tu círculo se queda para ellos sin tu cuenta.</p>
      <h2>Tus derechos</h2>
      <p>Puedes ver, corregir, descargar (Ajustes → Descargar mis datos) y borrar (Ajustes → Borrar mi cuenta) tus datos, y oponerte o limitar su uso escribiendo a [email]. También puedes reclamar ante la Agencia Española de Protección de Datos.</p>
    </LegalPage>
  );
}

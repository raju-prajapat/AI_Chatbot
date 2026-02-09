import { motion } from "framer-motion";
import { type LucideIcon } from "lucide-react";

interface FeatureCardProps {
  title: string;
  description: string;
  icon: LucideIcon;
  color: string;
  delay?: number;
}

export function FeatureCard({ title, description, icon: Icon, color, delay = 0 }: FeatureCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay }}
      viewport={{ once: true }}
      className="group relative"
    >
      <div className={`
        absolute inset-0 bg-gradient-to-br ${color} opacity-0 
        group-hover:opacity-10 rounded-3xl transition-opacity duration-300 transform scale-105
      `} />
      
      <div className="
        relative bg-white rounded-3xl p-8 h-full border-2 border-transparent
        group-hover:border-pink-100 group-hover:shadow-xl group-hover:shadow-pink-500/10
        transition-all duration-300
      ">
        <div className={`
          w-14 h-14 rounded-2xl flex items-center justify-center mb-6
          bg-gradient-to-br ${color} text-white shadow-lg transform 
          group-hover:scale-110 group-hover:rotate-3 transition-transform duration-300
        `}>
          <Icon className="w-7 h-7" />
        </div>
        
        <h3 className="font-display text-xl font-bold text-foreground mb-3">
          {title}
        </h3>
        
        <p className="text-muted-foreground leading-relaxed">
          {description}
        </p>
      </div>
    </motion.div>
  );
}

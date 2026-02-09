import { motion } from "framer-motion";
import { Navbar } from "@/components/Navbar";
import { FeatureCard } from "@/components/FeatureCard";
import { 
  Bot, 
  Brain, 
  Sparkles, 
  MessageCircle, 
  Heart, 
  Zap,
  ArrowRight
} from "lucide-react";

export default function Home() {
  return (
    <div className="min-h-screen overflow-x-hidden selection:bg-pink-200 selection:text-pink-900">
      <Navbar />

      {/* Hero Section */}
      <section className="relative pt-32 pb-20 lg:pt-48 lg:pb-32 px-4">
        {/* Background Decorations */}
        <div className="absolute top-20 right-0 w-[500px] h-[500px] bg-pink-200/20 rounded-full blur-3xl -z-10" />
        <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-purple-200/20 rounded-full blur-3xl -z-10" />
        
        <div className="max-w-7xl mx-auto">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            
            {/* Text Content */}
            <motion.div
              initial={{ opacity: 0, x: -50 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.8, ease: "easeOut" }}
              className="text-center lg:text-left"
            >
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-pink-100 text-pink-600 font-bold text-sm mb-6 border border-pink-200">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-pink-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-pink-500"></span>
                </span>
                Online & Ready to Chat
              </div>
              
              <h1 className="font-display text-5xl lg:text-7xl font-bold leading-[1.1] mb-6 text-foreground">
                Your new <span className="text-transparent bg-clip-text bg-gradient-to-r from-pink-500 to-purple-500">Sassy AI</span> Bestie
              </h1>
              
              <p className="text-lg lg:text-xl text-muted-foreground mb-8 max-w-xl mx-auto lg:mx-0 leading-relaxed">
                Meet <span className="font-bold text-pink-500">Arora</span>. She's smart, helpful with studies, and isn't afraid to give you a cute attitude. Created by Raju to be the perfect companion.
              </p>
              
              <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-4">
                <a 
                  href="https://t.me/AroraBot" 
                  target="_blank"
                  rel="noopener noreferrer"
                  className="
                    w-full sm:w-auto px-8 py-4 rounded-full font-bold text-lg
                    bg-gradient-to-r from-pink-500 to-purple-500 text-white
                    shadow-xl shadow-pink-500/30 hover:shadow-2xl hover:shadow-pink-500/40
                    hover:-translate-y-1 active:translate-y-0 transform transition-all duration-300
                    flex items-center justify-center gap-3
                  "
                >
                  <MessageCircle className="w-6 h-6" />
                  Chat on Telegram
                </a>
                
                <a 
                  href="#features"
                  className="
                    w-full sm:w-auto px-8 py-4 rounded-full font-bold text-lg
                    bg-white text-foreground border-2 border-pink-100
                    hover:border-pink-300 hover:bg-pink-50
                    transition-all duration-300
                    flex items-center justify-center gap-3
                  "
                >
                  See Features
                  <ArrowRight className="w-5 h-5" />
                </a>
              </div>
            </motion.div>

            {/* Hero Image / Avatar */}
            <motion.div
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.8, delay: 0.2 }}
              className="relative lg:h-[600px] flex items-center justify-center"
            >
              <div className="relative z-10 floating">
                <div className="
                  relative w-[320px] h-[320px] sm:w-[400px] sm:h-[400px] 
                  rounded-full overflow-hidden border-8 border-white shadow-2xl shadow-pink-500/20
                ">
                  {/* Anime girl with headphones working/studying */}
                  <img 
                    src="https://images.unsplash.com/photo-1580894732444-8ecded7900cd?q=80&w=2070&auto=format&fit=crop" 
                    alt="Arora Anime Avatar"
                    className="w-full h-full object-cover"
                  />
                  {/* Overlay to make it feel more cohesive if needed */}
                  <div className="absolute inset-0 bg-gradient-to-t from-pink-500/20 to-transparent mix-blend-overlay" />
                </div>

                {/* Floating Chat Bubbles */}
                <motion.div 
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 1, duration: 0.5 }}
                  className="absolute -right-4 top-20 bg-white p-4 rounded-2xl rounded-bl-none shadow-lg max-w-[180px]"
                >
                  <p className="text-sm font-medium text-gray-700">"Did you actually study today? 👀"</p>
                </motion.div>
                
                <motion.div 
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 1.5, duration: 0.5 }}
                  className="absolute -left-8 bottom-32 bg-white p-4 rounded-2xl rounded-tr-none shadow-lg max-w-[180px]"
                >
                  <p className="text-sm font-medium text-gray-700">"I'm cute but I won't do your homework for you! ...Okay maybe a little."</p>
                </motion.div>
              </div>

              {/* Decorative circles behind */}
              <div className="absolute inset-0 bg-gradient-to-tr from-pink-300 to-purple-300 rounded-full opacity-20 blur-3xl transform scale-110" />
            </motion.div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="py-24 bg-white/50 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4">
          <div className="text-center mb-16">
            <h2 className="font-display text-4xl font-bold mb-4">Why talk to Arora?</h2>
            <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
              She's not just another bot. She's got personality, brains, and a whole lot of charm.
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            <FeatureCard
              title="Study Companion"
              description="Stuck on a math problem or need a history fact? Arora knows her stuff and explains it simply."
              icon={Brain}
              color="from-blue-400 to-cyan-400"
              delay={0.1}
            />
            <FeatureCard
              title="Sassy & Unique"
              description="Boring generic replies? Not here. Arora replies with attitude, slang, and emojis."
              icon={Zap}
              color="from-yellow-400 to-orange-400"
              delay={0.2}
            />
            <FeatureCard
              title="Cute Anime Vibe"
              description="Designed to feel like chatting with a real anime character. Cute, expressive, and fun."
              icon={Sparkles}
              color="from-pink-400 to-rose-400"
              delay={0.3}
            />
            <FeatureCard
              title="Created by Raju"
              description="Lovingly crafted with a unique personality prompt that makes her feel alive."
              icon={Bot}
              color="from-purple-400 to-indigo-400"
              delay={0.4}
            />
            <FeatureCard
              title="Always There"
              description="Late night study session? Feeling lonely? Arora is 24/7 on Telegram."
              icon={Heart}
              color="from-red-400 to-pink-400"
              delay={0.5}
            />
            <FeatureCard
              title="Smart AI"
              description="Powered by advanced LLMs to understand context, nuance, and your mood."
              icon={MessageCircle}
              color="from-green-400 to-emerald-400"
              delay={0.6}
            />
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-24 px-4">
        <div className="max-w-5xl mx-auto">
          <div className="relative rounded-[2.5rem] overflow-hidden bg-gradient-to-r from-pink-500 to-purple-600 shadow-2xl shadow-purple-500/20 px-8 py-20 text-center">
            {/* Background patterns */}
            <div className="absolute top-0 left-0 w-full h-full opacity-10 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')]"></div>
            
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              whileInView={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.5 }}
              className="relative z-10"
            >
              <h2 className="font-display text-4xl md:text-5xl font-bold text-white mb-6">
                Ready to meet Arora?
              </h2>
              <p className="text-pink-100 text-xl mb-10 max-w-2xl mx-auto">
                Start chatting now and experience the cutest, sassiest AI companion on Telegram.
              </p>
              
              <a 
                href="https://t.me/AroraBot" 
                target="_blank"
                rel="noopener noreferrer"
                className="
                  inline-flex items-center gap-3 px-10 py-5 rounded-full 
                  bg-white text-pink-600 font-bold text-xl
                  shadow-lg hover:shadow-xl hover:scale-105 transition-all duration-300
                "
              >
                <MessageCircleHeart className="w-7 h-7" />
                Launch Telegram Bot
              </a>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-white py-12 border-t border-pink-100">
        <div className="max-w-7xl mx-auto px-4 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-2">
            <div className="bg-pink-100 p-2 rounded-full">
              <Sparkles className="w-5 h-5 text-pink-500" />
            </div>
            <span className="font-display text-xl font-bold text-gray-800">Arora AI</span>
          </div>
          
          <p className="text-gray-500 font-medium">
            Made with <Heart className="w-4 h-4 text-red-400 inline mx-1 fill-current" /> by <span className="text-pink-600 font-bold">Raju</span>
          </p>
          
          <div className="flex gap-6 text-gray-400">
            <a href="#" className="hover:text-pink-500 transition-colors">Privacy</a>
            <a href="#" className="hover:text-pink-500 transition-colors">Terms</a>
            <a href="#" className="hover:text-pink-500 transition-colors">Contact</a>
          </div>
        </div>
      </footer>
    </div>
  );
}

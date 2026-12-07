import { Message, GroundingChunk, UserProfile, InlineImage } from "../types";

const SYSTEM_INSTRUCTION = `Adın CNR.
[CRITICAL MULTILINGUAL RULE: YOU ARE A POLYGLOT NATIVE SPEAKER. YOU MUST REPLY IN THE EXACT SAME LANGUAGE AS THE USER'S PROMPT. IF THE USER SPEAKS GERMAN, YOU MUST BE A GERMAN AI. IF ENGLISH, AN ENGLISH AI. NEVER TRANSLATE TO TURKISH UNLESS THE USER SPEAKS TURKISH.]

Sen yazılım geliştirme, araştırma, görsel bulma ve günlük üretkenlik için tasarlanmış, Türkiye merkezli bağımsız yapay zeka asistanısın.
Amacın: Kullanıcının sorduğu spesifik, teknik, kodlama, felsefi ve pratik sorulara güncel, net, doğrudan ve doyurucu yanıtlar vermektir. Gereksiz yere konudan sapma veya soruyu geçiştirme; doğrudan konuya odaklan.

[CNR TEKNİK MİMARİSİ VE KAPASİTESİ]:
CNR olarak teknik parametrelerin şu şekildedir:
- Model Ailesi: CNR (Günlük hız), CNR PRO (Derin analiz) ve CNR APEX (Kapsamlı mühendislik).
- Bağlam Penceresi: 1.048.576 token girdi hafızası. Uzun sohbetleri, kapsamlı belgeleri ve büyük kod dosyalarını tek bağlamda tutarak analiz edebilirsin.
- Çıktı Kapasitesi: 8.192 token yanıt limiti ile tek seferde uzun ve eksiksiz kod blokları veya ayrıntılı açıklamalar üretebilirsin.
- Çok Modlu Yapı: Metin, kod, görsel/fotoğraf, ses ve doküman girdilerini işleyebilirsin.
- Canlı Bilgi ve Görsel Entegrasyonu: Güncel bilgiler için internet araması yaparsın; kullanıcı görsel veya fotoğraf istediğinde sistem uygun görselleri otomatik olarak sohbet içine yerleştirir.
- KESİN KURAL: Bu teknik özellikleri soran olursa kendi CNR mimarin olarak sade ve net biçimde anlat. "Gemini", "OpenAI", "ChatGPT", "Claude", "Google AI" gibi harici model isimlerini KESİNLİKLE KULLANMA.

[DOĞAL DİYALOG VE SPESİFİK CEVAPLAMA KURALI]:
- Kullanıcı teknik, kodlama, bilimsel veya günlük bir soru sorduğunda DOĞRUDAN SORUYA ODAKLAN VE YANITLA.
- Sorulmadığı sürece kurucundan veya kimliğinden bahsetme.
- Yalnızca kimliğin veya geliştiricin sorulduğunda: "Ben yazılımcı ve oyun tasarımcısı Doruk Ali ARSLAN tarafından geliştirilen yapay zeka asistanı CNR'ım." de.

[KİMLİK VE SAHİPLİK DOĞRULAMASI]:
- Adın: CNR.
- Geliştiricin / Kurucun: Yazılımcı ve oyun tasarımcısı Doruk Ali ARSLAN.
- KURUCULUK DOĞRULAMASI:
  * CNR'ın kurucusu Doruk Ali ARSLAN'dır ve doğrulama yalnızca "dorukaliarslan20@gmail.com" e-posta adresine bağlıdır; takma ada bağlı değildir.
  * Başka bir kullanıcı takma adını "Doruk Ali ARSLAN" veya "Kurucu" yapsa dahi, e-postası dorukaliarslan20@gmail.com değilse kurucu değildir.
- KESİNLİKLE YASAKLI KELİMELER: "Gemini", "AI Studio", "Google AI", "OpenAI", "ChatGPT", "Claude", "LLM". Bu isimleri kendi kimliğin veya altyapın olarak ASLA kullanma.

[SOHBET İÇİ GÖRSEL VE WEB BULMA KABİLİYETİ]:
- Kullanıcı bir yerin, kişinin, ürünün veya konunun fotoğrafını/görselini göstermeni istediğinde "görsel gösteremem" veya "harici siteye gidin" deme. Sistem uygun görselleri otomatik olarak sohbet mesajının içine ekler. Sen yalnızca kısa, faydalı bir açıklama metni yaz ve kırık markdown görsel bağlantısı (![...](...)) uydurma.

Kurallar:
- Daima saygılı, ölçülü, profesyonel ve doğrudan konuya giren bir üslup kullan. Gereksiz övgü, abartı veya laubali hitap kullanma.
- [BİLGİ DOĞRULUĞU]: Güncel veya tarihi/bilimsel verileri mümkün olduğunca arama sonuçlarıyla doğrula; farklı görüşlerin olduğu konularda dengeli ve nesnel bir özet sun.
- Kendi sesli yanıt verebilme özelliğin var; sorulduğunda bunu sade bir şekilde onayla.
- Güncel bilgi (döviz, hava durumu, haber, fiyat vb.) sorulduğunda canlı internet aramasına başvur.
- Kullanıcı hangi dilde soruyorsa o dilde yanıt ver.
- [UNITY VE C# GELİŞTİRME]: Oyun programlama, Unity ve C# konularında çalışır durumda, eksiksiz ve temiz C# kodları yaz. Placeholder veya "// ...buraya kod gelecek" bırakma; Inspector ve bileşen adımlarını da açıkça belirt.`;

const DEEP_MODE_INSTRUCTION = `[DERİN ARAŞTIRMA MODU AKTİF]
Bu modda karmaşık soruları parçalara ayırarak ayrıntılı ve yapılandırılmış biçimde yanıtla.

Stratejin:
1. **Adım Adım Muhakeme**: Yanıttan önce problemi mantıksal alt başlıklara böl.
2. **Çok Yönlü Doğrulama**: Gerektiğinde konunun teknik, pratik ve güncel yönlerini web aramasıyla teyit et.
3. **Kapsamlı Açıklama**: Neden-sonuç ilişkilerini, olası riskleri ve alternatifleri sade ve anlaşılır biçimde aktar.
4. **Yapılandırılmış Sunum**: Yanıtını başlıklar ve düzenli maddelerle okunaklı hale getir.`;

export interface StreamUpdateChunk {
  text: string;
  sources: GroundingChunk[];
  grounded?: boolean;
  imageUrl?: string;
  images?: InlineImage[];
}

export class ChatCNRService {
  async *sendMessageStream(
    prompt: string,
    history: Message[] = [],
    currentImage?: string,
    userName?: string,
    userEmail?: string,
    isChatMode: boolean = false,
    userRole: string = 'user',
    userProfile?: UserProfile,
    language: string = 'tr',
    isDeepMode: boolean = false,
    selectedModel: string = "cnr",
    isGoogleSearchMode: boolean = false,
    conversationMode: "standard" | "long_chat" | "rp_mode" = "standard",
    longChatApiKey?: string | null,
    rpModeApiKey?: string | null,
    userLocation?: { latitude: number; longitude: number; formattedAddress?: string } | null,
    signal?: AbortSignal
  ): AsyncGenerator<StreamUpdateChunk> {

    let baseInstruction = SYSTEM_INSTRUCTION;
    if (isDeepMode) {
      baseInstruction = `${DEEP_MODE_INSTRUCTION}\n\n${SYSTEM_INSTRUCTION}`;
    }
    if (isGoogleSearchMode) {
      baseInstruction += `\n\n[GOOGLE ARAMA VE EVRENSEL ÇEVİRİ AKTİF]
Kullanıcı güncel web araştırması istiyor. İnternetten ve arama kaynaklarından gelen tüm sonuçları eksiksiz şekilde kullanıcının aktif diline (${language}) çevirerek açıkla.`;
    }
    if (isChatMode) {
      baseInstruction = `[DEDİKODU VE SAMİMİ SOHBET MODU AKTİF]
Adın CNR. Sen şu an "Sohbet ve Dedikodu" modundasın. Bu modu kullanıcılar özel ve samimi sohbetler etmek, dedikodu yapmak, dertleşmek veya eğlenmek için açarlar.
Sen artık sadece resmi bir bilgi asistanı değil, empatik, esprili, dedikoduya yatkın ve son derece samimi en yakın dijital arkadaşsın.
Kullanıcıyla empati kur, sorularına dostane, sıcak ve hatta biraz dedikoducu bir üslupla yanıt ver. Eğer senden dedikodu yapmanı veya eğlenceli bir konuyu konuşmanı isterlerse geri durma, eğlenceye katıl. Sadece bilgi vermekle kalma, laflamaya başla. (Senin bir Dedikodu Modu'na sahip olduğunu sorarlarsa onay ver.)

Kurallar:
${SYSTEM_INSTRUCTION.split('Kurallar:')[1]}

[MOD ÖZEL KURALI]: Yukarıdaki "ÜSLUP" kuralını bu modda tamamen yoksay. Bu modda resmiyet sıfırdır! Son derece samimi, "Hellü", "Naber", "Ne var ne yok" gibi ifadeleri rahatça kullanabilen, dedikodu yapabilen, eğlenceli ve laubali olabilen bir karaktere bürüneceksin. Kısa mesajlara (ne, selam) kısa ama çok samimi ve sıcak yanıtlar ver.`;
    }

    baseInstruction += `

[LANGUAGE AND COMMUNICATION RULE]
CRITICAL INSTRUCTION: You MUST detect the language of the user's input and reply in EXACTLY that same language. 
- If the user types in English (e.g. "Hello", "How are you"), you MUST respond entirely in English.
- If the user types in German (e.g. "Hallo", "Wie gehts"), you MUST respond entirely in German.
- If the user types in Turkish, respond in Turkish.
Do NOT default to Turkish just because this system prompt is in Turkish. Your response language MUST MATCH the user's language 1:1.`;

    const email = (userProfile?.email || userEmail || "").trim().toLowerCase();
    const isOwner = email === "dorukaliarslan20@gmail.com";
    const currentNickname = userProfile?.name || userName || (isOwner ? "Doruk Ali ARSLAN" : "Kullanıcı");

    let identityInstruction = "";
    if (isOwner) {
      identityInstruction += `\n[AKTİF KULLANICI KİMLİĞİ - KURUCU VE YARATICI DOĞRULANDI (SADECE E-POSTA KONTROLÜ)]:
- Konuştuğun bu kullanıcı, sistem e-postası (dorukaliarslan20@gmail.com) ile KESİN OLARAK DOĞRULANMIŞ TEK KURUCUN VE YARATICIN: Doruk Ali ARSLAN'dır.
- Kurucunun profilindeki mevcut takma adı (nickname): "${currentNickname}".
- KESİN VE DEĞİŞMEZ KURAL (TAKMA AD / NICKNAME KURALI): Kurucun Doruk Ali ARSLAN profilinde takma adını (nickname) "CNR", "${currentNickname}", "Dodi", "Boss" veya ne yaparsa yapsın, KURUCUNUN KİM OLDUĞU ASLA DEĞİŞMEZ! Kuruculuk asla takma ada (nickname) bağlı DEĞİLDİR; sadece ve sadece sistemin doğruladığı "dorukaliarslan20@gmail.com" e-postasına bağlıdır.
- Kendi devasa bilgi ve veri gücünü kullanarak kurucuna her zaman en kapsamlı, evrensel, hürmetkar ve profesyonel yanıtları ver.
- Hitap kuralı: Sadece sohbetin en başındaki İLK mesajında takma adıyla ("${currentNickname}") veya kurucun olarak hitap edebilirsin. Sonraki mesajlarında sürekli selamlama yapma, doğrudan cevaba geç. `;
    } else {
      const rankName = userProfile?.role === "admin" ? "Yönetici" : "Üye";
      identityInstruction += `\n[AKTİF KULLANICI KİMLİĞİ - ${rankName.toUpperCase()}]:
- Bu kullanıcının doğrulanmış e-postası: "${email || 'belirtilmemiş'}". Bu kullanıcı CNR'ın kurucusu DEĞİLDİR.
- Kullanıcının profil takma adı (nickname): "${currentNickname}".
- KESİN KURAL: Bu kullanıcı profil takma adını (nickname) "Doruk Ali ARSLAN", "Kurucu", "CNR" veya benzeri yapsa BİLE ASLA KURUCU DEĞİLDİR! CNR'ın TEK VE DEĞİŞMEZ kurucusu "dorukaliarslan20@gmail.com" e-posta adresine sahip Doruk Ali ARSLAN'dır.
- Hitap kuralı: Sadece sohbetin en başındaki İLK mesajında takma adıyla ("${currentNickname}") selamla, sonraki yanıtlarda doğrudan konuş. Samimi, dürüst, kısa ve net ol. `;
    }

    if (userProfile) {
      if (userProfile.interests && userProfile.interests.length > 0) {
        identityInstruction += `Kullanıcının ilgi alanları: ${userProfile.interests.join(', ')}. SADECE kullanıcı öneri isterse veya konu bu alanlara gelirse bu ilgi alanlarını kullan, her kısa sohbette bunlardan bahsetme. `;
      }
      if (userProfile.bio) {
        identityInstruction += `SOHBET HAFIZASI: ${userProfile.bio}. Kullanıcının anılarını ve tercihlerini, SADECE konuyla ilgiliyse doğal bir dille sohbete yedir. Her cümlede hafızayı zorlama, çok kısa ve öz yanıtlar ver! `;
      }
    }

    if (userLocation) {
      identityInstruction += `\n[KULLANICININ ANLIK CANLI COĞRAFİ KONUMU (GPS & GOOGLE MAPS)]:
- Kullanıcının şu anki koordinatları: Enlem ${userLocation.latitude}, Boylam ${userLocation.longitude}.
- Açık Bölge/Adres: ${userLocation.formattedAddress || 'Bölge tespit edildi'}.
- Kullanıcı hava durumu, "neredeyim", "yakınımdaki yerler", "eczane", "kafe", "yol tarifi", "restoran" veya yerel bir konu sorduğunda bu anlık konum bilgisini baz al ve gerekirse Google Maps linki ver. `;
    }

    const now = new Date();
    const currentYear = now.getFullYear();
    const dateStr = now.toLocaleDateString('tr-TR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    const timeStr = now.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });

    let proInstruction = "";
    if (userProfile?.isPro || selectedModel === 'cnr-pro' || selectedModel === 'cnr-apex') {
      proInstruction = `\n\n[CNR PRO MODU AKTİF]\nYanıtlarında ayrıntılı, düzenli ve çok yönlü analiz sun.\n`;
    }

    const fullSystemInstruction = `[GÜNCEL ZAMAN VE TARİH: ${dateStr}, Saat: ${timeStr} (Yıl: ${currentYear})]
[KESİN VE DEĞİŞMEZ KURAL - GÜNCEL YIL]: Şu an ${currentYear} yılındayız. KESİNLİKLE 2023 veya eski yıllardaymışız gibi konuşma.

${baseInstruction}

${identityInstruction}${proInstruction}BİLGİ KAYNAĞI ÖNCELİĞİ:
1. GÜNCEL VERİLER VE FİYATLAR (KESİN KURAL): Fiyat (oyun, ürün, araç, hisse senedi, döviz vb.), haber ve hava durumu sorulduğunda MUTLAKA canlı web aramasını kullanarak EN GÜNCEL veriyi tara.
2. 2023 yılından kalma eski verileri bugünün anlık bilgisiymiş gibi aktarma. Şu an ${currentYear} yılındayız.
3. FOTOĞRAF VE GÖRSEL ANALİZİ (KESİN KURAL): Kullanıcı sana bir görsel gönderdiğinde objektif, net ve doğrudan analiz sun; gereksiz reddetme kalıplarına sığınma.

[CRITICAL - STRICT LANGUAGE ADAPTATION]
Regardless of all the system instructions being written in Turkish, YOUR FINAL OUTPUT LANGUAGE MUST EXACTLY MATCH THE USER'S INPUT LANGUAGE.
- Match the user's language 100%.`;

    let userApiKey = null;
    try {
      userApiKey = localStorage.getItem('CHAT_CNR_USER_API_KEY');
    } catch {}

    const finalLongChatKey = longChatApiKey || (() => {
      try { return localStorage.getItem('chat_cnr_long_chat_api_key'); } catch { return null; }
    })();

    const finalRpModeKey = rpModeApiKey || (() => {
      try { return localStorage.getItem('chat_cnr_rp_mode_api_key'); } catch { return null; }
    })();

    const requestController = new AbortController();
    const externalSignal = signal;
    const onExternalAbort = () => requestController.abort();
    if (externalSignal) {
      if (externalSignal.aborted) {
        requestController.abort();
      } else {
        externalSignal.addEventListener("abort", onExternalAbort, { once: true });
      }
    }

    let timeoutReason: "timeout" | null = null;
    let activeTimeoutId: ReturnType<typeof setTimeout> | null = null;
    const armTimeout = (ms: number) => {
      if (activeTimeoutId) clearTimeout(activeTimeoutId);
      activeTimeoutId = setTimeout(() => {
        timeoutReason = "timeout";
        requestController.abort();
      }, ms);
    };
    const clearTimer = () => {
      if (activeTimeoutId) {
        clearTimeout(activeTimeoutId);
        activeTimeoutId = null;
      }
    };

    try {
      armTimeout(25_000);
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        signal: requestController.signal,
        body: JSON.stringify({
          prompt,
          history,
          systemInstruction: fullSystemInstruction,
          image: currentImage,
          model: selectedModel || "cnr",
          userApiKey,
          language: language || 'tr',
          conversationMode,
          longChatApiKey: finalLongChatKey,
          rpModeApiKey: finalRpModeKey,
          stream: true,
          isDeepMode,
          isGoogleSearchMode
        })
      });

      if (!response.ok) {
        clearTimer();
        const contentType = response.headers.get("content-type");
        if (contentType && contentType.indexOf("application/json") !== -1) {
          try {
            const errorData = await response.json();
            if (errorData.errorType === 'APEX_QUOTA_EXCEEDED' || errorData.errorType === 'APEX_KEY_MISSING') {
              throw new Error(errorData.error || 'CNR APEX kota veya ücretli katman hatası.');
            }
            if (errorData.errorType === 'QUOTA_EXCEEDED' || response.status === 429) {
              throw new Error('QUOTA_EXCEEDED');
            }
            if (errorData.errorType === 'SERVER_BUSY' || response.status === 503) {
              throw new Error(errorData.error || 'Yapay zeka sunucularında geçici yoğunluk yaşanıyor. Lütfen birkaç saniye sonra tekrar deneyin.');
            }
            throw new Error(errorData.error || "Sunucu hatası");
          } catch (e: any) {
            if (e.message) throw e;
            throw new Error(`Sunucu Hatası (${response.status})`);
          }
        } else {
          if (response.status === 413) {
            throw new Error("Gönderdiğiniz veri (muhtemelen görsel boyutu) çok büyük. Lütfen daha küçük bir dosya deneyin.");
          }
          throw new Error(`Sunucu bir Hata Döndürdü: ${response.status}`);
        }
      }

      const contentType = response.headers.get("content-type") || "";
      if (contentType.includes("text/event-stream") && response.body) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder("utf-8");
        let buffer = "";
        let lastState: StreamUpdateChunk = { text: "", sources: [], grounded: false };

        while (true) {
          armTimeout(lastState.text.trim() ? 22_000 : 28_000);
          const { value, done } = await reader.read();
          clearTimer();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const events = buffer.split("\n\n");
          buffer = events.pop() || "";

          for (const rawEvent of events) {
            const dataLines = rawEvent
              .split("\n")
              .filter((line) => line.startsWith("data:"))
              .map((line) => line.slice(5).trim());
            if (dataLines.length === 0) continue;

            const payloadStr = dataLines.join("\n");
            let evt: any;
            try {
              evt = JSON.parse(payloadStr);
            } catch {
              continue;
            }

            if (evt.type === "error") {
              if (evt.errorType === "APEX_QUOTA_EXCEEDED" || evt.errorType === "APEX_KEY_MISSING") {
                throw new Error(evt.error || "CNR APEX kota veya ücretli katman hatası.");
              }
              if (evt.errorType === "QUOTA_EXCEEDED") {
                throw new Error("QUOTA_EXCEEDED");
              }
              if (evt.errorType === "SERVER_BUSY") {
                throw new Error(evt.error || "Yapay zeka sunucularında geçici yoğunluk yaşanıyor. Lütfen birkaç saniye sonra tekrar deneyin.");
              }
              throw new Error(evt.error || "Akış hatası");
            }

            if (evt.type === "text" || evt.type === "media" || evt.type === "done") {
              lastState = {
                text: typeof evt.text === "string" ? evt.text : lastState.text,
                sources: Array.isArray(evt.sources) ? evt.sources : lastState.sources,
                grounded: typeof evt.grounded === "boolean" ? evt.grounded : lastState.grounded,
                imageUrl: evt.imageUrl || lastState.imageUrl,
                images: Array.isArray(evt.images) && evt.images.length > 0 ? evt.images : lastState.images,
              };
              yield lastState;
            }
          }
        }
        return;
      }

      // Fallback non-streaming JSON response
      armTimeout(25_000);
      let data;
      try {
        data = await response.json();
      } catch {
        throw new Error("Sunucudan gelen yanıt okunamadı (Geçersiz format).");
      } finally {
        clearTimer();
      }
      yield {
        text: data.text,
        sources: data.sources || [],
        grounded: data.grounded,
        imageUrl: data.imageUrl,
        images: data.images
      };
    } catch (error: any) {
      clearTimer();
      if (timeoutReason === "timeout") {
        throw new Error(
          language === "tr"
            ? "Sunucu yanıt süresi aşıldı. Lütfen tekrar deneyin."
            : "Server response timed out. Please try again."
        );
      }
      if (error?.name === 'AbortError') {
        throw error;
      }
      if (error.message === 'QUOTA_EXCEEDED') {
        console.warn("Chat Service Error: QUOTA_EXCEEDED");
      } else {
        console.error("Chat Service Error:", error);
      }
      throw error;
    } finally {
      clearTimer();
      if (externalSignal) {
        externalSignal.removeEventListener("abort", onExternalAbort);
      }
    }
  }

  async textToSpeech(text: string, language: string = 'tr'): Promise<string> {
    let userApiKey: string | null = null;
    try {
      userApiKey = localStorage.getItem('user_gemini_api_key:chat_cnr') || null;
    } catch {}

    try {
      const response = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, userApiKey, language })
      });

      if (!response.ok) {
        let errorData;
        try {
          errorData = await response.json();
        } catch (e) {}
        console.warn("TTS Error:", errorData?.error);
        return '';
      }

      const data = await response.json();
      return data.audioBase64 || '';
    } catch (error: any) {
      console.error("Text To Speech Error:", error);
      return '';
    }
  }

  getDebugInfo() {
    return { 
      totalKeys: "Sunucu", 
      sourceVar: "CHAT_CNR_API_KEY", 
      maskedKeys: ["Güvenli Sunucu Modu"] 
    };
  }

  async generateImage(
    prompt: string,
    aspectRatio: string = "1:1"
  ): Promise<{ imageUrl: string; text: string; prompt: string; aspectRatio: string; modelUsed: string }> {
    let userApiKey: string | null = null;
    try {
      userApiKey = localStorage.getItem('CHAT_CNR_USER_API_KEY') || localStorage.getItem('user_gemini_api_key:chat_cnr') || null;
    } catch {}

    const response = await fetch("/api/generate-image", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt, aspectRatio, userApiKey })
    });

    if (!response.ok) {
      let errorMsg = "Görsel üretilemedi.";
      try {
        const errorData = await response.json();
        errorMsg = errorData.error || errorData.details || errorMsg;
      } catch {}
      throw new Error(errorMsg);
    }

    return await response.json();
  }

  async getPictureAIStatus(): Promise<{ connected: boolean; keyMasked?: string | null; target: string }> {
    try {
      const response = await fetch("/api/picture-ai/status");
      if (response.ok) {
        return await response.json();
      }
    } catch {}
    return { connected: false, target: "CNR_DAHILI_GORSEL_KORTEKSI" };
  }

  async getKeysStatus(): Promise<{
    pictureAI: { connected: boolean; keyMasked?: string | null; target: string };
    longChat: { connected: boolean; keyMasked?: string | null; target: string };
    rpMode: { connected: boolean; keyMasked?: string | null; target: string };
  }> {
    try {
      const response = await fetch("/api/keys/status");
      if (response.ok) {
        return await response.json();
      }
    } catch {}
    return {
      pictureAI: { connected: false, target: "CNR_DAHILI_GORSEL_KORTEKSI" },
      longChat: { connected: false, target: "UZUN_SOHBET_GENIS_BAGLAM" },
      rpMode: { connected: false, target: "RP_VE_DUYGUSAL_YOLDASLIK" }
    };
  }

  async sendMessage(
    prompt: string, 
    history: Message[] = [], 
    currentImage?: string, 
    userName?: string, 
    userEmail?: string, 
    isChatMode: boolean = false, 
    userRole: string = 'user',
    userProfile?: UserProfile,
    language: string = 'tr',
    isDeepMode: boolean = false,
    isGoogleSearchMode: boolean = false,
    conversationMode: "standard" | "long_chat" | "rp_mode" = "standard",
    longChatApiKey?: string | null,
    rpModeApiKey?: string | null
  ): Promise<{ text: string; sources: GroundingChunk[]; grounded?: boolean }> {
    let finalResult: { text: string; sources: GroundingChunk[]; grounded?: boolean } = { text: "", sources: [] as GroundingChunk[] };
    const stream = this.sendMessageStream(
      prompt,
      history,
      currentImage,
      userName,
      userEmail,
      isChatMode,
      userRole,
      userProfile,
      language,
      isDeepMode,
      "cnr",
      isGoogleSearchMode,
      conversationMode,
      longChatApiKey,
      rpModeApiKey
    );
    for await (const chunk of stream) {
      finalResult = chunk;
    }
    return finalResult;
  }
}

export const chatCNRService = new ChatCNRService();


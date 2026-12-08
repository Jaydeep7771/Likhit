/**
 * Seed catalog: Indian kirana staples with multilingual aliases.
 *
 * The alias lists are the actual intelligence of this system. Each one mixes:
 *   - the English name and its common misspellings  ("Suger", "Sugr")
 *   - the Hindi name in Devanagari                  ("शक्कर", "चीनी")
 *   - the same word romanised as people type it     ("shakkar", "cheeni")
 *   - Punjabi / Gujarati / Bengali forms where used ("ਚੀਨੀ", "ખાંડ", "চিনি")
 *   - regional synonyms                             ("khand", "burra")
 *
 * Adding a vertical (pharmacy, warehouse parts, invoice line items) means
 * replacing this file. Nothing in the pipeline is grocery-specific.
 */
import type { Product } from '../../../types/domain.js';

export type SeedProduct = Omit<Product, 'embedding'>;

const p = (
  id: string,
  canonicalName: string,
  category: string,
  brand: string | null,
  unitHint: string | null,
  languages: string[],
  aliases: string[],
): SeedProduct => ({ id, canonicalName, brand, category, aliases, languages, unitHint });

export const SEED_CATALOG: SeedProduct[] = [
  // --- Sweeteners -----------------------------------------------------------
  p('sugar', 'Sugar', 'Sweeteners', null, 'kg', ['en', 'hi', 'pa', 'gu', 'bn'], [
    'Sugar', 'Suger', 'Sugr', 'Suga', 'Shakkar', 'Shakar', 'Chini', 'Cheeni', 'Khand',
    'शक्कर', 'शक्कर', 'चीनी', 'चिनी', 'खांड', 'शकर',
    'ਚੀਨੀ', 'ਖੰਡ', 'ਸ਼ੱਕਰ', 'ખાંડ', 'চিনি', 'White Sugar', 'Refined Sugar',
  ]),
  p('jaggery', 'Jaggery', 'Sweeteners', null, 'kg', ['en', 'hi', 'pa', 'gu'], [
    'Jaggery', 'Gud', 'Gur', 'Gurr', 'गुड़', 'गुड', 'ਗੁੜ', 'ગોળ', 'Shakkar Gud', 'Organic Jaggery',
  ]),
  p('honey', 'Honey', 'Sweeteners', null, 'ml', ['en', 'hi'], [
    'Honey', 'Shahad', 'Sahad', 'शहद', 'ਸ਼ਹਿਦ', 'મધ', 'Madhu',
  ]),

  // --- Flours & grains ------------------------------------------------------
  p('wheat-flour', 'Wheat Flour', 'Flours', null, 'kg', ['en', 'hi', 'pa', 'gu'], [
    'Wheat Flour', 'Atta', 'Aata', 'Ata', 'Attah', 'Gehu Atta', 'Gehun ka Atta', 'Chakki Atta',
    'आटा', 'अट्टा', 'गेहूं का आटा', 'गेहूँ आटा', 'ਆਟਾ', 'ਕਣਕ ਦਾ ਆਟਾ', 'લોટ', 'আটা', 'Whole Wheat Flour',
  ]),
  p('maida', 'Refined Flour (Maida)', 'Flours', null, 'kg', ['en', 'hi'], [
    'Maida', 'Mada', 'Refined Flour', 'All Purpose Flour', 'मैदा', 'ਮੈਦਾ', 'મેદો',
  ]),
  p('besan', 'Gram Flour (Besan)', 'Flours', null, 'kg', ['en', 'hi', 'pa'], [
    'Besan', 'Basan', 'Gram Flour', 'Chickpea Flour', 'बेसन', 'ਵੇਸਣ', 'ਬੇਸਣ', 'ચણાનો લોટ',
  ]),
  p('suji', 'Semolina (Suji)', 'Flours', null, 'kg', ['en', 'hi'], [
    'Suji', 'Sooji', 'Rava', 'Semolina', 'सूजी', 'रवा', 'ਸੂਜੀ', 'સોજી',
  ]),
  p('rice', 'Rice', 'Grains', null, 'kg', ['en', 'hi', 'pa', 'bn'], [
    'Rice', 'Chawal', 'Chaval', 'Chaawal', 'Rise', 'चावल', 'चाँवल', 'ਚਾਵਲ', 'ચોખા', 'চাল', 'Sona Masoori',
  ]),
  p('basmati-rice', 'Basmati Rice', 'Grains', null, 'kg', ['en', 'hi'], [
    'Basmati Rice', 'Basmati', 'Basmathi', 'बासमती चावल', 'बासमती', 'ਬਾਸਮਤੀ', 'Long Grain Rice',
  ]),
  p('poha', 'Flattened Rice (Poha)', 'Grains', null, 'kg', ['en', 'hi'], [
    'Poha', 'Pauva', 'Chiwda', 'Flattened Rice', 'पोहा', 'चिवड़ा', 'ਪੋਹਾ', 'પૌંઆ',
  ]),
  p('oats', 'Oats', 'Grains', null, 'g', ['en', 'hi'], [
    'Oats', 'Oat', 'Jai', 'ओट्स', 'जई', 'Rolled Oats', 'Quaker Oats',
  ]),

  // --- Pulses ---------------------------------------------------------------
  p('toor-dal', 'Toor Dal', 'Pulses', null, 'kg', ['en', 'hi', 'pa', 'gu'], [
    'Toor Dal', 'Tur Dal', 'Arhar Dal', 'Arhar', 'Toovar', 'Tuvar Dal', 'Dal', 'Daal', 'Dhal',
    'दाल', 'दाल', 'अरहर दाल', 'अरहर की दाल', 'तूर दाल', 'ਦਾਲ', 'ਅਰਹਰ ਦਾਲ', 'તુવેર દાળ', 'ডাল', 'Pigeon Pea',
  ]),
  p('moong-dal', 'Moong Dal', 'Pulses', null, 'kg', ['en', 'hi', 'pa'], [
    'Moong Dal', 'Mung Dal', 'Moong', 'Green Gram', 'मूंग दाल', 'मूँग', 'ਮੂੰਗੀ ਦਾਲ', 'મગ દાળ',
  ]),
  p('chana-dal', 'Chana Dal', 'Pulses', null, 'kg', ['en', 'hi', 'pa'], [
    'Chana Dal', 'Channa Dal', 'Split Chickpea', 'चना दाल', 'ਛੋਲੇ ਦਾਲ', 'ચણા દાળ',
  ]),
  p('masoor-dal', 'Masoor Dal', 'Pulses', null, 'kg', ['en', 'hi'], [
    'Masoor Dal', 'Masur Dal', 'Red Lentil', 'मसूर दाल', 'मसूर की दाल', 'ਮਸਰ ਦਾਲ', 'મસૂર દાળ',
  ]),
  p('urad-dal', 'Urad Dal', 'Pulses', null, 'kg', ['en', 'hi'], [
    'Urad Dal', 'Urd Dal', 'Black Gram', 'उड़द दाल', 'उरद दाल', 'ਮਾਂਹ ਦੀ ਦਾਲ',
  ]),
  p('rajma', 'Rajma (Kidney Beans)', 'Pulses', null, 'kg', ['en', 'hi', 'pa'], [
    'Rajma', 'Raajma', 'Kidney Beans', 'राजमा', 'ਰਾਜਮਾਹ', 'રાજમા',
  ]),
  p('kabuli-chana', 'Chickpeas (Kabuli Chana)', 'Pulses', null, 'kg', ['en', 'hi'], [
    'Kabuli Chana', 'Chana', 'Chhole', 'Chole', 'Chickpeas', 'Garbanzo', 'छोले', 'चना', 'काबुली चना', 'ਛੋਲੇ',
  ]),

  // --- Edible oils & fats ---------------------------------------------------
  p('refined-oil', 'Refined Cooking Oil', 'Oils', null, 'L', ['en', 'hi', 'pa'], [
    'Oil', 'Refined Oil', 'Cooking Oil', 'Tel', 'Tail', 'Sunflower Oil', 'Soybean Oil', 'Vegetable Oil',
    'तेल', 'रिफाइंड तेल', 'खाने का तेल', 'ਤੇਲ', 'તેલ', 'তেল',
  ]),
  p('mustard-oil', 'Mustard Oil', 'Oils', null, 'L', ['en', 'hi', 'pa'], [
    'Mustard Oil', 'Sarson ka Tel', 'Sarson Tel', 'Kachi Ghani', 'सरसों का तेल', 'सरसों तेल', 'ਸਰੋਂ ਦਾ ਤੇਲ',
  ]),
  p('coconut-oil', 'Coconut Oil', 'Oils', null, 'ml', ['en', 'hi'], [
    'Coconut Oil', 'Nariyal Tel', 'Nariyal ka Tel', 'नारियल तेल', 'ਨਾਰੀਅਲ ਤੇਲ', 'કોપરેલ',
  ]),
  p('ghee', 'Ghee', 'Dairy', null, 'kg', ['en', 'hi', 'pa', 'gu'], [
    'Ghee', 'Ghi', 'Desi Ghee', 'Clarified Butter', 'घी', 'देसी घी', 'ਘਿਓ', 'ઘી', 'ঘি',
  ]),

  // --- Dairy ----------------------------------------------------------------
  p('milk', 'Milk', 'Dairy', null, 'L', ['en', 'hi', 'pa', 'gu', 'bn'], [
    'Milk', 'Milk Packet', 'Doodh', 'Dudh', 'Dood', 'दूध', 'ਦੁੱਧ', 'દૂધ', 'দুধ', 'Toned Milk', 'Full Cream Milk',
  ]),
  p('curd', 'Curd', 'Dairy', null, 'g', ['en', 'hi', 'pa'], [
    'Curd', 'Dahi', 'Dahee', 'Yogurt', 'दही', 'ਦਹੀਂ', 'દહીં',
  ]),
  p('paneer', 'Paneer', 'Dairy', null, 'g', ['en', 'hi', 'pa'], [
    'Paneer', 'Panir', 'Cottage Cheese', 'पनीर', 'ਪਨੀਰ', 'પનીર',
  ]),
  p('butter', 'Butter', 'Dairy', 'Amul', 'g', ['en', 'hi'], [
    'Butter', 'Makhan', 'Maakhan', 'Amul Butter', 'मक्खन', 'बटर', 'ਮੱਖਣ', 'માખણ',
  ]),
  p('cheese', 'Cheese', 'Dairy', 'Amul', 'g', ['en', 'hi'], [
    'Cheese', 'Chees', 'Cheese Slice', 'Amul Cheese', 'चीज़', 'पनीर स्लाइस',
  ]),

  // --- Spices ---------------------------------------------------------------
  p('salt', 'Salt', 'Spices', 'Tata', 'kg', ['en', 'hi', 'pa', 'gu'], [
    'Salt', 'Namak', 'Namk', 'Tata Salt', 'Iodised Salt', 'नमक', 'ਨਮਕ', 'મીઠું', 'নুন', 'Sendha Namak',
  ]),
  p('turmeric', 'Turmeric Powder', 'Spices', null, 'g', ['en', 'hi', 'pa'], [
    'Turmeric', 'Turmeric Powder', 'Haldi', 'Haldee', 'हल्दी', 'हल्दी पाउडर', 'ਹਲਦੀ', 'હળદર',
  ]),
  p('red-chilli', 'Red Chilli Powder', 'Spices', null, 'g', ['en', 'hi', 'pa'], [
    'Red Chilli Powder', 'Chilli Powder', 'Mirch', 'Lal Mirch', 'Mirchi', 'लाल मिर्च', 'मिर्च पाउडर', 'ਮਿਰਚ', 'મરચું',
  ]),
  p('coriander-powder', 'Coriander Powder', 'Spices', null, 'g', ['en', 'hi'], [
    'Coriander Powder', 'Dhania Powder', 'Dhaniya', 'धनिया', 'धनिया पाउडर', 'ਧਨੀਆ', 'ધાણા',
  ]),
  p('cumin', 'Cumin Seeds', 'Spices', null, 'g', ['en', 'hi'], [
    'Cumin', 'Cumin Seeds', 'Jeera', 'Zeera', 'जीरा', 'ਜੀਰਾ', 'જીરું',
  ]),
  p('mustard-seeds', 'Mustard Seeds', 'Spices', null, 'g', ['en', 'hi'], [
    'Mustard Seeds', 'Rai', 'Sarson', 'राई', 'सरसों', 'ਰਾਈ', 'રાઈ',
  ]),
  p('garam-masala', 'Garam Masala', 'Spices', null, 'g', ['en', 'hi'], [
    'Garam Masala', 'Masala', 'Garm Masala', 'गरम मसाला', 'मसाला', 'ਗਰਮ ਮਸਾਲਾ', 'ગરમ મસાલો',
  ]),
  p('black-pepper', 'Black Pepper', 'Spices', null, 'g', ['en', 'hi'], [
    'Black Pepper', 'Kali Mirch', 'Pepper', 'काली मिर्च', 'ਕਾਲੀ ਮਿਰਚ', 'મરી',
  ]),
  p('cardamom', 'Cardamom', 'Spices', null, 'g', ['en', 'hi'], [
    'Cardamom', 'Elaichi', 'Ilaichi', 'इलायची', 'ਇਲਾਇਚੀ', 'એલચી',
  ]),
  p('cloves', 'Cloves', 'Spices', null, 'g', ['en', 'hi'], [
    'Cloves', 'Laung', 'Lavang', 'लौंग', 'ਲੌਂਗ', 'લવિંગ',
  ]),
  p('asafoetida', 'Asafoetida (Hing)', 'Spices', null, 'g', ['en', 'hi'], [
    'Hing', 'Asafoetida', 'Heeng', 'हींग', 'ਹਿੰਗ', 'હિંગ',
  ]),

  // --- Beverages ------------------------------------------------------------
  p('tea', 'Tea Leaves', 'Beverages', null, 'g', ['en', 'hi', 'pa', 'bn'], [
    'Tea', 'Tea Leaves', 'Chai', 'Chai Patti', 'Chaay', 'Chay', 'चाय', 'चाय पत्ती', 'ਚਾਹ', 'ચા', 'চা',
    'Red Label', 'Tata Tea',
  ]),
  p('coffee', 'Coffee', 'Beverages', null, 'g', ['en', 'hi'], [
    'Coffee', 'Cofee', 'Kaafi', 'कॉफी', 'काफ़ी', 'ਕੌਫੀ', 'Instant Coffee', 'Nescafe',
  ]),
  p('soft-drink', 'Soft Drink', 'Beverages', null, 'ml', ['en', 'hi'], [
    'Soft Drink', 'Cold Drink', 'Thanda', 'कोल्ड ड्रिंक', 'ठंडा', 'Coke', 'Pepsi', 'Limca',
  ]),
  p('mineral-water', 'Packaged Drinking Water', 'Beverages', null, 'L', ['en', 'hi'], [
    'Water', 'Mineral Water', 'Pani', 'Paani', 'Water Bottle', 'पानी', 'पानी की बोतल', 'ਪਾਣੀ', 'Bisleri',
  ]),

  // --- Packaged food --------------------------------------------------------
  p('maggi', 'Instant Noodles', 'Packaged Food', 'Maggi', 'pkt', ['en', 'hi'], [
    'Maggi', 'Magi', 'Maggie', 'Noodles', 'Instant Noodles', 'Maggi Noodles', '2 Minute Noodles',
    'मैगी', 'मेगी', 'नूडल्स', 'ਮੈਗੀ',
  ]),
  p('biscuits', 'Biscuits', 'Packaged Food', null, 'pkt', ['en', 'hi', 'pa'], [
    'Biscuits', 'Biscuit', 'Biskut', 'Bisket', 'बिस्कुट', 'ਬਿਸਕੁਟ', 'બિસ્કિટ', 'Parle G', 'Marie',
  ]),
  p('bread', 'Bread', 'Packaged Food', null, 'pkt', ['en', 'hi'], [
    'Bread', 'Bred', 'Pav', 'ब्रेड', 'पाव', 'ਬਰੈੱਡ', 'Double Roti',
  ]),
  p('eggs', 'Eggs', 'Packaged Food', null, 'dozen', ['en', 'hi', 'pa'], [
    'Eggs', 'Egg', 'Anda', 'Ande', 'अंडा', 'अंडे', 'ਆਂਡੇ', 'ઈંડા', 'ডিম',
  ]),
  p('vermicelli', 'Vermicelli (Sewai)', 'Packaged Food', null, 'g', ['en', 'hi'], [
    'Sewai', 'Seviyan', 'Vermicelli', 'Semiya', 'सेवई', 'सेंवइयां', 'ਸੇਵੀਆਂ',
  ]),
  p('papad', 'Papad', 'Packaged Food', null, 'pkt', ['en', 'hi'], [
    'Papad', 'Papadum', 'Pappad', 'पापड़', 'ਪਾਪੜ', 'પાપડ',
  ]),
  p('pickle', 'Pickle', 'Packaged Food', null, 'g', ['en', 'hi', 'pa'], [
    'Pickle', 'Achar', 'Achaar', 'अचार', 'ਆਚਾਰ', 'અથાણું',
  ]),
  p('ketchup', 'Tomato Ketchup', 'Packaged Food', null, 'g', ['en', 'hi'], [
    'Ketchup', 'Tomato Ketchup', 'Sauce', 'Tomato Sauce', 'सॉस', 'टोमैटो सॉस', 'केचप',
  ]),
  p('cornflakes', 'Cornflakes', 'Packaged Food', null, 'g', ['en', 'hi'], [
    'Cornflakes', 'Corn Flakes', 'कॉर्नफ्लेक्स', 'Kelloggs',
  ]),

  // --- Dry fruits -----------------------------------------------------------
  p('almonds', 'Almonds', 'Dry Fruits', null, 'g', ['en', 'hi', 'pa'], [
    'Almonds', 'Almond', 'Badam', 'Baadam', 'बादाम', 'ਬਦਾਮ', 'બદામ',
  ]),
  p('cashews', 'Cashew Nuts', 'Dry Fruits', null, 'g', ['en', 'hi'], [
    'Cashew', 'Cashews', 'Kaju', 'काजू', 'ਕਾਜੂ', 'કાજુ',
  ]),
  p('raisins', 'Raisins', 'Dry Fruits', null, 'g', ['en', 'hi'], [
    'Raisins', 'Kishmish', 'Kismis', 'किशमिश', 'ਕਿਸ਼ਮਿਸ਼', 'કિસમિસ',
  ]),
  p('peanuts', 'Peanuts', 'Dry Fruits', null, 'g', ['en', 'hi'], [
    'Peanuts', 'Groundnut', 'Moongfali', 'Mungfali', 'मूंगफली', 'ਮੂੰਗਫਲੀ', 'સિંગદાણા',
  ]),

  // --- Vegetables -----------------------------------------------------------
  p('onion', 'Onion', 'Vegetables', null, 'kg', ['en', 'hi', 'pa', 'gu'], [
    'Onion', 'Onin', 'Pyaz', 'Pyaaz', 'Kanda', 'प्याज', 'प्याज़', 'ਪਿਆਜ਼', 'ડુંગળી', 'পেঁয়াজ',
  ]),
  p('potato', 'Potato', 'Vegetables', null, 'kg', ['en', 'hi', 'pa', 'bn'], [
    'Potato', 'Potatoes', 'Aloo', 'Alu', 'आलू', 'ਆਲੂ', 'બટાકા', 'আলু',
  ]),
  p('tomato', 'Tomato', 'Vegetables', null, 'kg', ['en', 'hi', 'pa'], [
    'Tomato', 'Tamatar', 'Tamaatar', 'टमाटर', 'ਟਮਾਟਰ', 'ટામેટા',
  ]),
  p('garlic', 'Garlic', 'Vegetables', null, 'g', ['en', 'hi', 'pa'], [
    'Garlic', 'Lehsun', 'Lahsun', 'लहसुन', 'ਲਸਣ', 'લસણ',
  ]),
  p('ginger', 'Ginger', 'Vegetables', null, 'g', ['en', 'hi', 'pa'], [
    'Ginger', 'Adrak', 'Adarak', 'अदरक', 'ਅਦਰਕ', 'આદુ',
  ]),
  p('green-chilli', 'Green Chilli', 'Vegetables', null, 'g', ['en', 'hi'], [
    'Green Chilli', 'Hari Mirch', 'Mirchi', 'हरी मिर्च', 'ਹਰੀ ਮਿਰਚ', 'લીલાં મરચાં',
  ]),
  p('coriander-leaves', 'Coriander Leaves', 'Vegetables', null, 'g', ['en', 'hi'], [
    'Coriander Leaves', 'Hara Dhania', 'Dhania Patti', 'हरा धनिया', 'धनिया पत्ती', 'ਹਰਾ ਧਨੀਆ',
  ]),
  p('lemon', 'Lemon', 'Vegetables', null, 'pc', ['en', 'hi'], [
    'Lemon', 'Nimbu', 'Neembu', 'Lime', 'नींबू', 'ਨਿੰਬੂ', 'લીંબુ',
  ]),

  // --- Household & personal care -------------------------------------------
  p('detergent-powder', 'Detergent Powder', 'Household', null, 'kg', ['en', 'hi'], [
    'Detergent', 'Detergent Powder', 'Washing Powder', 'Surf', 'Nirma', 'Ariel',
    'सर्फ', 'डिटर्जेंट', 'कपड़े धोने का पाउडर', 'ਸਰਫ',
  ]),
  p('bath-soap', 'Bath Soap', 'Personal Care', null, 'pc', ['en', 'hi', 'pa'], [
    'Soap', 'Bath Soap', 'Sabun', 'Saabun', 'साबुन', 'नहाने का साबुन', 'ਸਾਬਣ', 'સાબુ', 'Lux', 'Lifebuoy',
  ]),
  p('dishwash-bar', 'Dishwash Bar', 'Household', null, 'pc', ['en', 'hi'], [
    'Dishwash', 'Dishwash Bar', 'Vim Bar', 'Bartan Sabun', 'बर्तन साबुन', 'विम', 'ਭਾਂਡੇ ਸਾਬਣ',
  ]),
  p('toothpaste', 'Toothpaste', 'Personal Care', null, 'g', ['en', 'hi'], [
    'Toothpaste', 'Tooth Paste', 'Manjan', 'Colgate', 'टूथपेस्ट', 'मंजन', 'ਟੂਥਪੇਸਟ',
  ]),
  p('shampoo', 'Shampoo', 'Personal Care', null, 'ml', ['en', 'hi'], [
    'Shampoo', 'Shampu', 'शैम्पू', 'ਸ਼ੈਂਪੂ', 'શેમ્પૂ',
  ]),
  p('hair-oil', 'Hair Oil', 'Personal Care', null, 'ml', ['en', 'hi'], [
    'Hair Oil', 'Baal ka Tel', 'Parachute', 'Navratna', 'बालों का तेल', 'हेयर ऑयल', 'ਵਾਲਾਂ ਦਾ ਤੇਲ',
  ]),
  p('matchbox', 'Matchbox', 'Household', null, 'pc', ['en', 'hi'], [
    'Matchbox', 'Match Box', 'Maachis', 'Machis', 'माचिस', 'ਮਾਚਿਸ', 'દીવાસળી',
  ]),
  p('agarbatti', 'Incense Sticks', 'Household', null, 'pkt', ['en', 'hi'], [
    'Agarbatti', 'Incense', 'Incense Sticks', 'अगरबत्ती', 'ਅਗਰਬੱਤੀ', 'અગરબત્તી',
  ]),
  p('phenyl', 'Floor Cleaner', 'Household', null, 'L', ['en', 'hi'], [
    'Phenyl', 'Phenol', 'Floor Cleaner', 'Lizol', 'फिनाइल', 'फर्श क्लीनर', 'ਫਿਨਾਇਲ',
  ]),
  p('garbage-bags', 'Garbage Bags', 'Household', null, 'pkt', ['en', 'hi'], [
    'Garbage Bags', 'Dustbin Bags', 'Kachra Bag', 'कचरा बैग', 'डस्टबिन बैग',
  ]),
];

/** Fail fast on a duplicate id - a silent clobber in a seed is hard to spot. */
const seen = new Set<string>();
for (const product of SEED_CATALOG) {
  if (seen.has(product.id)) throw new Error(`Duplicate seed product id: ${product.id}`);
  seen.add(product.id);
}

export const SEED_CATALOG_SIZE = SEED_CATALOG.length;

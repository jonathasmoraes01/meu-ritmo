import type { Ingredient, Recipe } from './model'
import type { Category } from './shopping'

export const mealTypes = ['Café da manhã', 'Almoço', 'Café da tarde', 'Jantar', 'Petisco'] as const
export type MealType = typeof mealTypes[number]
export const prepMethods = ['Pronto para consumir', 'Sem cozinhar', 'Air fryer', 'Micro-ondas', 'Fogão', 'Forno'] as const
export type PrepMethod = typeof prepMethods[number]

const ingredient = (name: string, quantity: number, unit: string, category: Category): Ingredient => ({ name, quantity, unit, category })
const meat = (name: string, quantity: number) => ingredient(name, quantity, 'g', 'Açougue')
const fresh = (name: string, quantity: number, unit = 'g') => ingredient(name, quantity, unit, 'Hortifruti')
const grocery = (name: string, quantity: number, unit = 'g') => ingredient(name, quantity, unit, 'Mercearia')
const dairy = (name: string, quantity: number) => ingredient(name, quantity, 'g', 'Laticínios')
const bakery = (name: string, quantity: number, unit = 'un') => ingredient(name, quantity, unit, 'Padaria')

const bread = bakery('Pão francês', 1)
const cheese = dairy('Muçarela', 30)
const coffee = ingredient('Café em pó', 10, 'g', 'Bebidas')
const egg = grocery('Ovo', 2, 'un')
const onion = fresh('Cebola', 30)
const lettuce = fresh('Alface', 40)
const tomato = fresh('Tomate', 75)
const banana = fresh('Banana', 1, 'un')
const rice = grocery('Arroz', 65)
const beans = grocery('Feijão', 45)
const chicken = meat('Peito de frango', 140)
const cookedChicken = ingredient('Frango cozido desfiado', 90, 'g', 'Outros')
const groundBeef = meat('Carne moída', 130)
const wrap = grocery('Tortilha tipo Rap10', 1, 'un')
const sauce = grocery('Molho de tomate', 60)
const carrot = fresh('Cenoura', 80)
const potato = fresh('Batata', 170)

const breakfast: MealType[] = ['Café da manhã', 'Café da tarde']
const main: MealType[] = ['Almoço', 'Jantar']
const afternoon: MealType[] = ['Café da tarde', 'Jantar']

function recipe(id: string, name: string, types: MealType[], minutes: number, method: PrepMethod, ingredients: Ingredient[], instructions: string, servings = 1): Recipe {
  return {
    id, name, slot: types[0], minutes, method,
    tags: [...types, ...(id === 'marmita' ? ['Marmitas'] : []), ...(id === 'sobras' ? ['Sobras'] : [])],
    ingredients: ingredients.map(item => ({ ...item, quantity: item.quantity / servings })),
    instructions: servings === 1 ? instructions : `Para preparar ${servings} porções, multiplique as quantidades abaixo por ${servings}. ${instructions}`,
    difficulty: minutes >= 30 ? 'Intermediário' : 'Fácil',
  }
}

export const catalog: Recipe[] = [
  recipe('pao-misto', 'Pão com presunto e muçarela, café e banana', breakfast, 5, 'Sem cozinhar',
    [bread, ingredient('Presunto', 30, 'g', 'Frios'), cheese, coffee, banana],
    'Passe o café em água quente. Corte o pão, recheie com o presunto e a muçarela e sirva com a banana.'),
  recipe('pao-ovos', 'Pão com ovos mexidos', breakfast, 10, 'Fogão',
    [bread, egg], 'Mexa os ovos em uma frigideira até firmarem e coloque no pão.'),
  recipe('pao-minas', 'Pão com queijo minas e mamão', breakfast, 2, 'Sem cozinhar',
    [bread, dairy('Queijo minas', 40), fresh('Mamão', 120)], 'Fatie o queijo, recheie o pão e corte o mamão.'),
  recipe('pao-frango', 'Pão com frango desfiado e queijo', breakfast, 5, 'Micro-ondas',
    [bread, cookedChicken, cheese], 'Recheie o pão com o frango já cozido e a muçarela. Aqueça até o recheio ficar bem quente.'),
  recipe('bife', 'Arroz, feijão e bife acebolado', main, 35, 'Fogão',
    [rice, beans, meat('Bife bovino', 150), onion, lettuce],
    'Cozinhe arroz e feijão, ou use porções já prontas. Grelhe o bife, refogue a cebola e sirva com alface higienizada.'),
  recipe('carne-moida', 'Arroz, feijão e carne moída', main, 25, 'Fogão',
    [rice, beans, groundBeef, tomato, onion],
    'Refogue a cebola e a carne moída até cozinhar por completo, junte o tomate e sirva com arroz e feijão já cozidos.'),
  recipe('carne-panela', 'Carne de panela com arroz e cenoura', main, 50, 'Fogão',
    [{ ...rice, quantity: 130 }, { ...beans, quantity: 90 }, meat('Acém bovino', 300), { ...carrot, quantity: 160 }, onion],
    'Doure o acém em cubos com cebola e cozinhe em água até amaciar. Junte a cenoura no final e sirva com arroz e feijão.', 2),
  recipe('carne-assada', 'Carne assada, arroz e legumes', main, 60, 'Forno',
    [rice, beans, meat('Maminha', 160), carrot, onion],
    'Asse a carne com cebola até atingir o ponto desejado. Sirva com cenoura cozida, arroz e feijão.'),
  recipe('frango-grelhado', 'Frango grelhado, arroz, feijão e salada', main, 25, 'Fogão',
    [rice, beans, chicken, lettuce, tomato], 'Grelhe o frango até cozinhar por completo e sirva com arroz e feijão prontos, alface e tomate higienizados.'),
  recipe('sobrecoxa', 'Sobrecoxa assada com batata', main, 40, 'Forno',
    [rice, beans, meat('Sobrecoxa de frango', 200), potato],
    'Asse a sobrecoxa e as batatas até dourar e o frango cozinhar por completo. Sirva com arroz e feijão.'),
  recipe('tilapia', 'Tilápia, arroz, feijão e legumes', main, 25, 'Air fryer',
    [rice, beans, ingredient('Filé de tilápia congelado', 160, 'g', 'Congelados'), carrot],
    'Descongele o filé na geladeira e asse na air fryer até cozinhar. Sirva com arroz, feijão e cenoura cozida.'),
  recipe('pao-carne', 'Pão com carne moída', afternoon, 5, 'Micro-ondas',
    [bread, ingredient('Carne moída cozida', 100, 'g', 'Outros'), tomato],
    'Aqueça a carne moída já cozida até ficar bem quente, recheie o pão e acrescente tomate higienizado.'),
  recipe('sanduiche', 'Sanduíche natural de frango', afternoon, 5, 'Sem cozinhar',
    [bakery('Fatia de pão integral', 2), cookedChicken, carrot, lettuce, dairy('Requeijão', 20)],
    'Misture o frango cozido com cenoura ralada e requeijão. Monte no pão com alface higienizada.'),
  recipe('tapioca', 'Tapioca recheada com queijo e tomate', breakfast, 10, 'Fogão',
    [grocery('Goma de tapioca', 60), cheese, tomato],
    'Peneire a goma na frigideira, aqueça até unir, recheie com queijo e tomate e dobre.'),
  recipe('iogurte', 'Iogurte com banana e aveia', breakfast, 2, 'Sem cozinhar',
    [dairy('Iogurte natural', 170), banana, grocery('Aveia', 20)],
    'Fatie a banana e misture com o iogurte e a aveia.'),
  recipe('torrada-pate', 'Torradas com patê de atum', afternoon, 5, 'Sem cozinhar',
    [bakery('Torradas', 45, 'g'), grocery('Atum em lata', 80), dairy('Iogurte natural', 40)],
    'Escorra o atum, misture com o iogurte e sirva com as torradas.'),
  recipe('omelete', 'Omelete recheada com queijo e tomate', afternoon, 10, 'Fogão',
    [egg, cheese, tomato], 'Bata os ovos. Cozinhe na frigideira, acrescente o recheio, dobre e termine de firmar.'),
  recipe('hamburguer', 'Hambúrguer caseiro', main, 15, 'Air fryer',
    [groundBeef, bakery('Pão de hambúrguer', 1), cheese, tomato, lettuce],
    'Modele a carne, asse até cozinhar por completo e monte com queijo, tomate e alface.'),
  recipe('wrap', 'Wrap de frango', afternoon, 5, 'Sem cozinhar',
    [wrap, cookedChicken, lettuce, dairy('Requeijão', 20)], 'Passe requeijão na tortilha, coloque o frango cozido e a alface, depois enrole.'),
  recipe('pizza', 'Pizza de Rap10', afternoon, 10, 'Air fryer',
    [wrap, sauce, cheese, tomato], 'Cubra a tortilha com molho, queijo e tomate. Asse até a massa ficar firme e o queijo derreter.'),
  recipe('pastel', 'Pastel na air fryer', afternoon, 15, 'Air fryer',
    [grocery('Massa de pastel', 2, 'un'), cookedChicken, cheese],
    'Recheie a massa com frango cozido e queijo, feche as bordas e asse até dourar.'),
  recipe('macarrao', 'Macarrão à bolonhesa', main, 25, 'Fogão',
    [grocery('Macarrão', 100), groundBeef, { ...sauce, quantity: 160 }, onion],
    'Cozinhe o macarrão. Refogue a cebola com a carne até cozinhar e junte o molho. Misture na hora de servir.'),
  recipe('sopa', 'Sopa de legumes com carne', main, 45, 'Fogão',
    [meat('Acém bovino', 300), { ...potato, quantity: 250 }, { ...carrot, quantity: 160 }, onion, fresh('Abobrinha', 160)],
    'Refogue cebola e carne, cubra com água e cozinhe até amaciar. Junte os legumes em cubos e termine de cozinhar.', 2),
  recipe('batata', 'Batata na air fryer com queijo', afternoon, 15, 'Air fryer',
    [potato, cheese], 'Corte a batata em cubos pequenos e asse até ficar macia e dourada. Acrescente o queijo no fim.'),
  recipe('marmita', 'Marmita de arroz, feijão e frango', main, 30, 'Fogão',
    [{ ...rice, quantity: 260 }, { ...beans, quantity: 180 }, { ...chicken, quantity: 560 }, { ...carrot, quantity: 320 }],
    'Prepare os ingredientes e divida entre quatro recipientes. Refrigere ou congele as porções que ficam para outro dia.', 4),
  recipe('sobras', 'Refeição com sobras de arroz e frango', main, 5, 'Micro-ondas',
    [ingredient('Arroz cozido', 140, 'g', 'Outros'), cookedChicken, ingredient('Legumes cozidos', 90, 'g', 'Outros')],
    'Use sobras já refrigeradas. Misture e reaqueça por completo. Registre no estoque os ingredientes já cozidos para descontá-los das compras.'),
]

export interface Snack {
  id: string
  name: string
  quantity: number
  unit: string
  category: 'Petiscos' | 'Salgadinhos e besteirinhas'
}

export function normalizeFood(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase().replace(/\s+/g, ' ')
}

const snacksPractical = [
  'Amendoim torrado', 'Castanha de caju', 'Mix de castanhas', 'Mix de frutas secas', 'Pipoca', 'Biscoito de polvilho',
  'Torradinhas', 'Biscoito integral salgado', 'Biscoito de arroz', 'Queijo em cubos', 'Azeitonas', 'Tomate-cereja',
  'Grão-de-bico crocante', 'Patê de frango', 'Patê de atum', 'Iogurte individual', 'Barrinha', 'Maçã',
  'Banana', 'Snacks de milho', 'Snacks de legumes',
]
const snacksOccasional = [
  'Cheetos', 'Fandangos', 'Doritos', 'Ruffles', 'Baconzitos', 'Amendoim japonês', 'Salgadinho de milho',
  'Biscoito salgado', 'Cream cracker', 'Chocolate', 'Bombom', 'Biscoito doce', 'Paçoca', 'Gelatina', 'Picolé', 'Coca-Cola Zero',
]
const snackGroup = (names: string[], category: Snack['category']): Snack[] =>
  names.map(name => ({ id: 'snack-' + normalizeFood(name).replace(/\s/g, '-'), name, unit: 'un', quantity: 1, category }))

export const snacks = [
  ...snackGroup(snacksPractical, 'Petiscos'),
  ...snackGroup(snacksOccasional, 'Salgadinhos e besteirinhas'),
]

export function snackRecipe(snack: Snack): Recipe {
  return recipe(snack.id, snack.name, ['Petisco'], 0, 'Pronto para consumir', [
    ingredient(snack.name, snack.quantity, snack.unit, snack.category),
  ], 'Sirva ou abra quando quiser. As unidades na lista são estimativas de compra.')
}

export const fullCatalog = [...catalog, ...snacks.map(snackRecipe)]

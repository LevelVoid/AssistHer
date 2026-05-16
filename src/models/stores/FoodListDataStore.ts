const foodCatalog = require('../../assets/data/food_catalog.json');

export interface FoodItem {
    id: number;
    name: string;
    protein: number;
    fat: number;
    carbs: number;
    fiber: number;
    calories: number;
    servingSize: number;
    unit: string;
    image: string;
}

class FoodListDataStore {
    private items: FoodItem[] = [];

    constructor() {
        this.items = foodCatalog;
    }

    loadFoodItems(): FoodItem[] {
        return this.items;
    }

    foodItem(byId: number): FoodItem | undefined {
        return this.items.find(item => item.id === byId);
    }

    searchFoodItems(query: string): FoodItem[] {
        if (!query) return this.items;
        const lowerQuery = query.toLowerCase();
        return this.items.filter(item => item.name.toLowerCase().includes(lowerQuery));
    }
}

export const foodListDataStore = new FoodListDataStore();

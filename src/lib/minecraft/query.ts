import { queryOptions } from '@tanstack/react-query';
import { librarySearch } from './knowledge.functions';
export const minecraftLibraryOptions=queryOptions({queryKey:['minecraft-library'],queryFn:()=>librarySearch({data:{query:'',category:'',sourceType:'',version:'',channel:'stable'}})});